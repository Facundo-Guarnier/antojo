-- supabase/migrations-draft/plataforma_endurecer_superadmin.sql
-- ============================================================
-- Endurecimiento del superadmin tras la auditoría adversarial (2026-10-07).
--
-- 🔗 guarnold-hub/docs/cuenta-central.md §Superadmin · 20261007003512 · 20261007021547
--
-- ## Qué cierra
--
-- 1. 🔴 «El 2FA lo activa el mismo que robó la contraseña». `aal2` solo prueba que ALGUIEN pasó un
--    TOTP, ⊥ que fuera el dueño: con la contraseña de un admin sin 2FA, el atacante enrolaba el
--    suyo, subía a aal2 y administraba. Lo mismo con `service_role` (la API de admin de Auth borra
--    factores y cambia contraseñas). Ahora la SESIÓN tiene que haber subido a aal2 con un factor
--    verificado ANTERIOR al momento en que se dio el rol (`administradores.desde`): un factor nuevo
--    ⊥ sirve. Consecuencia buscada y documentada: dar el rol SIEMPRE después de activar el 2FA; y
--    si el admin cambia de teléfono, el dueño vuelve a dar el rol por SQL.
-- 2. 🔴 Acciones sensibles piden un código TOTP de los últimos 5 min (`amr`), ⊥ solo aal2: un
--    token robado o un XSS en una app ⊥ las puede ejecutar sin el teléfono. Las lecturas (listar,
--    auditoría) piden solo aal2.
-- 3. Orígenes de apps: solo `https://<dominio con TLD>` (⊥ puerto, IP, localhost, host mal formado).
--    Remitente: solo `@guarnold.com.ar` (el dominio verificado en Resend).
-- 4. Invitaciones: vencen a los 30 días (un buzón reasignado ⊥ hereda el acceso).
-- 5. `service_role` pierde TRUNCATE/REFERENCES/TRIGGER sobre las tablas de plataforma.
-- 6. Auditoría: también el cumplimiento de una invitación y «unirme».
-- ============================================================

-- ── 1 y 2. El chequeo del administrador ──────────────────────────────────────

DROP FUNCTION IF EXISTS plataforma._exigir_administrador();

CREATE OR REPLACE FUNCTION plataforma._exigir_administrador(p_reciente BOOLEAN DEFAULT true)
RETURNS VOID
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_sesion UUID := nullif((SELECT auth.jwt()) ->> 'session_id', '')::UUID;
BEGIN
  IF NOT plataforma.es_administrador() THEN
    RAISE EXCEPTION 'Solo para quien administra las apps.'
      USING ERRCODE = '42501', HINT = 'cuenta';
  END IF;
  IF coalesce((SELECT auth.jwt()) ->> 'aal', '') <> 'aal2' THEN
    RAISE EXCEPTION 'Para administrar tenés que haber entrado con el código de verificación (activalo en Mi cuenta).'
      USING ERRCODE = '42501', HINT = 'cuenta';
  END IF;

  -- La sesión subió a aal2 con un factor verificado y ANTERIOR al rol. Un factor enrolado después
  -- (por quien tenga la contraseña, o vía la API de admin de Auth) ⊥ cuenta.
  IF NOT EXISTS (
    SELECT 1
    FROM auth.sessions s
    JOIN auth.mfa_factors f ON f.id = s.factor_id
    JOIN plataforma.administradores a ON a.user_id = s.user_id
    WHERE s.id = v_sesion
      AND s.user_id = v_uid
      AND f.status = 'verified'
      AND f.factor_type = 'totp'
      AND f.created_at < a.desde
  ) THEN
    RAISE EXCEPTION 'Tu verificación en dos pasos es posterior al rol de administrador. Pedile al dueño que te lo vuelva a dar.'
      USING ERRCODE = '42501', HINT = 'cuenta';
  END IF;

  IF p_reciente AND NOT EXISTS (
    SELECT 1
    FROM jsonb_array_elements(coalesce((SELECT auth.jwt()) -> 'amr', '[]'::JSONB)) AS e
    WHERE e ->> 'method' = 'totp'
      AND (e ->> 'timestamp')::BIGINT >= extract(epoch FROM now())::BIGINT - 300
  ) THEN
    -- DETAIL 'reverificar': el servidor le pide el código a la pantalla y reintenta.
    RAISE EXCEPTION 'Para esto ingresá un código de verificación nuevo.'
      USING ERRCODE = '42501', HINT = 'cuenta', DETAIL = 'reverificar';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION plataforma._exigir_administrador(BOOLEAN) FROM PUBLIC, anon, authenticated;

-- Las lecturas ⊥ piden código reciente (aal2 + factor anterior alcanza).
CREATE OR REPLACE FUNCTION plataforma.admin_auditoria(p_limite INTEGER DEFAULT 100)
RETURNS SETOF plataforma.auditoria
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM plataforma._exigir_administrador(false);
  RETURN QUERY
  SELECT * FROM plataforma.auditoria
  ORDER BY cuando DESC, id DESC
  LIMIT least(greatest(coalesce(p_limite, 100), 1), 500);
END;
$$;

DROP FUNCTION IF EXISTS plataforma.admin_usuarios();
CREATE FUNCTION plataforma.admin_usuarios()
RETURNS TABLE (
  id UUID,
  email TEXT,
  creado TIMESTAMPTZ,
  ultimo_ingreso TIMESTAMPTZ,
  apps TEXT[],
  es_admin BOOLEAN,
  bloqueado BOOLEAN
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM plataforma._exigir_administrador(false);
  RETURN QUERY
  SELECT u.id, u.email::TEXT, u.created_at, u.last_sign_in_at,
         coalesce(array_agg(a.app ORDER BY a.app) FILTER (WHERE a.app IS NOT NULL), '{}'),
         EXISTS (SELECT 1 FROM plataforma.administradores ad WHERE ad.user_id = u.id),
         coalesce(u.banned_until > now(), false)
  FROM auth.users u
  LEFT JOIN plataforma.app_access a ON a.user_id = u.id AND a.revoked_at IS NULL
  WHERE u.deleted_at IS NULL
  GROUP BY u.id
  ORDER BY u.email;
END;
$$;
REVOKE ALL ON FUNCTION plataforma.admin_usuarios() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION plataforma.admin_auditoria(INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION plataforma.admin_usuarios() TO authenticated;
GRANT EXECUTE ON FUNCTION plataforma.admin_auditoria(INTEGER) TO authenticated;

-- ── 3. Validación de orígenes y remitente ────────────────────────────────────

UPDATE plataforma.configuracion
SET avisos_remitente = 'Guarnold ID <avisos@guarnold.com.ar>'
WHERE avisos_remitente !~ '@guarnold\.com\.ar>?$';

ALTER TABLE plataforma.configuracion DROP CONSTRAINT IF EXISTS configuracion_avisos_remitente_check;
ALTER TABLE plataforma.configuracion
  ADD CONSTRAINT configuracion_avisos_remitente_check
  CHECK (avisos_remitente ~ '^[^<>@]*<?[a-z0-9._-]+@guarnold\.com\.ar>?$');
ALTER TABLE plataforma.configuracion ALTER COLUMN avisos_remitente
  SET DEFAULT 'Guarnold ID <avisos@guarnold.com.ar>';

CREATE OR REPLACE FUNCTION plataforma.admin_configurar(
  p_origenes_apps TEXT[],
  p_avisos_remitente TEXT
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  o TEXT;
  limpios TEXT[] := '{}';
  v_antes JSON := plataforma.config_publica();
BEGIN
  PERFORM plataforma._exigir_administrador();
  FOREACH o IN ARRAY coalesce(p_origenes_apps, '{}') LOOP
    o := lower(rtrim(trim(o), '/'));
    CONTINUE WHEN o = '';
    -- https + dominio con TLD de letras: ⊥ puerto, ⊥ IP, ⊥ localhost, ⊥ etiquetas vacías o con guion
    -- en la punta, ⊥ comodines.
    IF o !~ '^https://([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$' OR length(o) > 253 THEN
      RAISE EXCEPTION '«%» no es un origen: tiene que ser https://dominio (sin puerto, sin ruta, sin comodines).', o
        USING ERRCODE = '22023', HINT = 'cuenta';
    END IF;
    IF NOT o = ANY (limpios) THEN
      limpios := limpios || o;
    END IF;
  END LOOP;
  IF coalesce(trim(p_avisos_remitente), '') !~ '^[^<>@]*<?[a-z0-9._-]+@guarnold\.com\.ar>?$' THEN
    RAISE EXCEPTION 'El remitente tiene que ser una dirección @guarnold.com.ar (el dominio verificado en Resend).'
      USING ERRCODE = '22023', HINT = 'cuenta';
  END IF;
  UPDATE plataforma.configuracion
  SET origenes_apps = limpios,
      avisos_remitente = trim(p_avisos_remitente),
      actualizada = now(),
      actualizada_por = (SELECT auth.uid())
  WHERE id;
  PERFORM plataforma._auditar('configuracion', NULL,
    jsonb_build_object('antes', v_antes, 'despues', plataforma.config_publica()));
  RETURN plataforma.config_publica();
END;
$$;

-- ── 4 y 6. Invitaciones que vencen y se auditan ──────────────────────────────

CREATE OR REPLACE FUNCTION plataforma._cumplir_invitaciones()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_apps TEXT[];
BEGIN
  IF NEW.email_confirmed_at IS NULL OR NEW.email IS NULL THEN
    RETURN NEW;
  END IF;
  BEGIN
    SELECT array_agg(i.app) INTO v_apps
    FROM plataforma.invitaciones i
    WHERE i.email = lower(NEW.email) AND i.usada IS NULL AND i.creada > now() - INTERVAL '30 days';

    IF v_apps IS NOT NULL THEN
      INSERT INTO plataforma.app_access (user_id, app, granted_by, nota)
      SELECT NEW.id, i.app, i.invitada_por, 'invitación'
      FROM plataforma.invitaciones i
      WHERE i.email = lower(NEW.email) AND i.usada IS NULL AND i.creada > now() - INTERVAL '30 days'
      ON CONFLICT (user_id, app) DO NOTHING;

      UPDATE plataforma.invitaciones SET usada = now()
      WHERE email = lower(NEW.email) AND usada IS NULL AND creada > now() - INTERVAL '30 days';

      PERFORM plataforma._auditar('invitacion_cumplida', NEW.id, jsonb_build_object('apps', v_apps));
    END IF;
  EXCEPTION WHEN OTHERS THEN
    -- Un fallo acá ⊥ puede frenar el alta o el login de nadie: se registra y sigue.
    RAISE WARNING 'plataforma._cumplir_invitaciones(%): %', NEW.id, SQLERRM;
  END;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION plataforma.unirme(p_app TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Volvé a entrar.' USING ERRCODE = '42501', HINT = 'cuenta';
  END IF;
  IF coalesce((SELECT registro FROM plataforma.apps WHERE app = p_app), '') <> 'abierto' THEN
    RAISE EXCEPTION 'Esta app es solo por invitación.' USING ERRCODE = '42501', HINT = 'cuenta';
  END IF;
  -- Un acceso REVOCADO por un administrador ⊥ se reabre solo con «unirme».
  IF EXISTS (SELECT 1 FROM plataforma.app_access
             WHERE user_id = v_uid AND app = p_app AND revoked_at IS NOT NULL) THEN
    RAISE EXCEPTION 'Tu acceso a esta app fue quitado. Hablá con quien la administra.'
      USING ERRCODE = '42501', HINT = 'cuenta';
  END IF;
  INSERT INTO plataforma.app_access (user_id, app, nota)
  VALUES (v_uid, p_app, 'se unió (registro abierto)')
  ON CONFLICT (user_id, app) DO NOTHING;
  PERFORM plataforma._auditar('se_unio', v_uid, jsonb_build_object('app', p_app));
END;
$$;

-- ── 5. service_role: sin TRUNCATE / REFERENCES / TRIGGER ─────────────────────

REVOKE TRUNCATE, REFERENCES, TRIGGER ON
  plataforma.app_access, plataforma.apps, plataforma.administradores,
  plataforma.invitaciones, plataforma.configuracion, plataforma.auditoria
FROM service_role;
