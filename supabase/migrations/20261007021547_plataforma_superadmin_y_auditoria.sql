-- supabase/migrations-draft/plataforma_superadmin_y_auditoria.sql
-- ============================================================
-- El superadministrador de Guarnold ID: blindado contra escaladas, auditado, y con gestión de
-- cuentas (cerrar sesiones, bloquear).
--
-- 🔗 guarnold-hub/docs/cuenta-central.md §«cuenta never holds the service_role key»
--
-- ## Modelo de amenaza (lo que esto cierra)
--
-- 1. Un usuario común que se da a sí mismo el rol: ⊥ hay grant de escritura sobre
--    `administradores` para anon/authenticated/service_role (20261007003512), y ADEMÁS:
-- 2. Una función SECURITY DEFINER futura (corre como postgres) que por error escriba en
--    `administradores`: el trigger `_blindar_administradores` rechaza TODA escritura que venga por la
--    API (sesión `authenticator`, o con `auth.uid()` presente), sin importar el rol efectivo. Solo un
--    cambio directo en la base (SQL Editor del dueño, migración del CI) puede dar o quitar el rol.
-- 3. Un administrador comprometido que bloquea al dueño: ⊥ se puede bloquear ni cerrar las
--    sesiones de OTRO administrador desde la app; tampoco a uno mismo.
-- 4. Acciones sin rastro: toda acción de administración y todo alta/baja de administrador queda en
--    `plataforma.auditoria`, que ⊥ se puede editar ni borrar por la API (sin grants, sin policies, y
--    un trigger que rechaza UPDATE/DELETE salvo desde la base).
--
-- ## Dar el rol (dueño, en el SQL Editor de Supabase; queda auditado)
--
--   insert into plataforma.administradores (user_id)
--   select id from auth.users where email = '<tu email>';
-- ============================================================

-- ── Auditoría ────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS plataforma.auditoria (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  cuando TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- NULL = un cambio hecho directo en la base (SQL Editor, migración), ⊥ desde la app.
  actor UUID,
  actor_email TEXT,
  accion TEXT NOT NULL,
  objetivo UUID,
  objetivo_email TEXT,
  detalle JSONB NOT NULL DEFAULT '{}'
);
COMMENT ON TABLE plataforma.auditoria IS
  'Rastro de toda acción de administración y de todo alta/baja de administrador. Solo se agrega; se lee con admin_auditoria().';
CREATE INDEX IF NOT EXISTS auditoria_cuando_idx ON plataforma.auditoria (cuando DESC);
ALTER TABLE plataforma.auditoria ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON plataforma.auditoria FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION plataforma._desde_la_api()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  -- PostgREST se conecta como `authenticator` y cambia de rol: session_user lo delata aunque el
  -- código corra dentro de una función SECURITY DEFINER (donde current_user = postgres).
  SELECT session_user = 'authenticator' OR (SELECT auth.uid()) IS NOT NULL;
$$;
REVOKE ALL ON FUNCTION plataforma._desde_la_api() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION plataforma._auditar(
  p_accion TEXT,
  p_objetivo UUID DEFAULT NULL,
  p_detalle JSONB DEFAULT '{}'
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor UUID := (SELECT auth.uid());
BEGIN
  INSERT INTO plataforma.auditoria (actor, actor_email, accion, objetivo, objetivo_email, detalle)
  VALUES (
    v_actor,
    (SELECT email::TEXT FROM auth.users WHERE id = v_actor),
    p_accion,
    p_objetivo,
    (SELECT email::TEXT FROM auth.users WHERE id = p_objetivo),
    coalesce(p_detalle, '{}')
  );
END;
$$;
REVOKE ALL ON FUNCTION plataforma._auditar(TEXT, UUID, JSONB) FROM PUBLIC, anon, authenticated;

-- La auditoría solo crece: ⊥ se edita ni se borra desde la API (ni siquiera vía una función).
CREATE OR REPLACE FUNCTION plataforma._auditoria_inmutable()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF plataforma._desde_la_api() THEN
    RAISE EXCEPTION 'La auditoría no se puede modificar.' USING ERRCODE = '42501';
  END IF;
  RETURN coalesce(NEW, OLD);
END;
$$;
REVOKE ALL ON FUNCTION plataforma._auditoria_inmutable() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS auditoria_inmutable ON plataforma.auditoria;
CREATE TRIGGER auditoria_inmutable
  BEFORE UPDATE OR DELETE ON plataforma.auditoria
  FOR EACH ROW EXECUTE FUNCTION plataforma._auditoria_inmutable();

-- ── Blindaje del rol ─────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION plataforma._blindar_administradores()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF plataforma._desde_la_api() THEN
    RAISE EXCEPTION 'El rol de administrador solo se da o se quita directo en la base.'
      USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'INSERT' THEN
    PERFORM plataforma._auditar('administrador_alta', NEW.user_id);
  ELSIF TG_OP = 'DELETE' THEN
    PERFORM plataforma._auditar('administrador_baja', OLD.user_id);
  ELSE
    PERFORM plataforma._auditar('administrador_cambio', NEW.user_id,
      jsonb_build_object('antes', OLD.user_id, 'despues', NEW.user_id));
  END IF;
  RETURN coalesce(NEW, OLD);
END;
$$;
REVOKE ALL ON FUNCTION plataforma._blindar_administradores() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS blindar_administradores ON plataforma.administradores;
CREATE TRIGGER blindar_administradores
  BEFORE INSERT OR UPDATE OR DELETE ON plataforma.administradores
  FOR EACH ROW EXECUTE FUNCTION plataforma._blindar_administradores();
-- TRUNCATE ⊥ dispara triggers de fila: nadie de la API tiene el privilegio (se revoca igual).
REVOKE TRUNCATE ON plataforma.administradores, plataforma.auditoria FROM PUBLIC, anon, authenticated, service_role;

-- ── Las acciones de administración, ahora auditadas ──────────────────────────

CREATE OR REPLACE FUNCTION plataforma.admin_dar_acceso(p_user UUID, p_app TEXT, p_dar BOOLEAN)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM plataforma._exigir_administrador();
  IF NOT EXISTS (SELECT 1 FROM plataforma.apps WHERE app = p_app) THEN
    RAISE EXCEPTION 'Esa app no existe.' USING ERRCODE = '22023', HINT = 'cuenta';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = p_user) THEN
    RAISE EXCEPTION 'Esa cuenta no existe.' USING ERRCODE = '22023', HINT = 'cuenta';
  END IF;
  IF p_dar THEN
    INSERT INTO plataforma.app_access (user_id, app, granted_by, nota)
    VALUES (p_user, p_app, (SELECT auth.uid()), 'otorgado desde Guarnold ID')
    ON CONFLICT (user_id, app) DO UPDATE
      SET revoked_at = NULL, granted_at = now(), granted_by = EXCLUDED.granted_by, nota = EXCLUDED.nota;
  ELSE
    UPDATE plataforma.app_access SET revoked_at = now()
    WHERE user_id = p_user AND app = p_app AND revoked_at IS NULL;
  END IF;
  PERFORM plataforma._auditar(CASE WHEN p_dar THEN 'acceso_dado' ELSE 'acceso_quitado' END,
    p_user, jsonb_build_object('app', p_app));
END;
$$;

CREATE OR REPLACE FUNCTION plataforma.admin_invitar(p_email TEXT, p_app TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_email TEXT := lower(trim(p_email));
  v_user UUID;
BEGIN
  PERFORM plataforma._exigir_administrador();
  IF v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN
    RAISE EXCEPTION 'Ese email no es válido.' USING ERRCODE = '22023', HINT = 'cuenta';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM plataforma.apps WHERE app = p_app) THEN
    RAISE EXCEPTION 'Esa app no existe.' USING ERRCODE = '22023', HINT = 'cuenta';
  END IF;

  SELECT u.id INTO v_user FROM auth.users u
  WHERE lower(u.email) = v_email AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL;

  IF v_user IS NOT NULL THEN
    PERFORM plataforma.admin_dar_acceso(v_user, p_app, true);
    RETURN 'acceso';
  END IF;

  INSERT INTO plataforma.invitaciones (email, app, invitada_por)
  VALUES (v_email, p_app, (SELECT auth.uid()))
  ON CONFLICT (email, app) DO UPDATE
    SET usada = NULL, creada = now(), invitada_por = EXCLUDED.invitada_por;
  PERFORM plataforma._auditar('invitacion', NULL, jsonb_build_object('email', v_email, 'app', p_app));
  RETURN 'invitado';
END;
$$;

-- Envuelve la versión de 20261007003512 (que valida) y deja el rastro con el antes y el después.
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
    IF o !~ '^https?://[a-z0-9.-]+(:[0-9]+)?$' THEN
      RAISE EXCEPTION '«%» no es un origen: tiene que ser https://dominio (sin ruta, sin comodines).', o
        USING ERRCODE = '22023', HINT = 'cuenta';
    END IF;
    IF NOT o = ANY (limpios) THEN
      limpios := limpios || o;
    END IF;
  END LOOP;
  IF coalesce(trim(p_avisos_remitente), '') !~ '^[^<>@]*<?[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+>?$' THEN
    RAISE EXCEPTION 'El remitente tiene que ser un email, o «Nombre <email>».'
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

-- ── Gestión de cuentas ───────────────────────────────────────────────────────

-- Lo común a cerrar sesiones y bloquear: la cuenta existe, ⊥ es uno mismo, ⊥ es otro administrador.
CREATE OR REPLACE FUNCTION plataforma._exigir_cuenta_gestionable(p_user UUID)
RETURNS VOID
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = p_user) THEN
    RAISE EXCEPTION 'Esa cuenta no existe.' USING ERRCODE = '22023', HINT = 'cuenta';
  END IF;
  IF p_user = (SELECT auth.uid()) THEN
    RAISE EXCEPTION 'Sobre tu propia cuenta, usá Mi cuenta.' USING ERRCODE = '42501', HINT = 'cuenta';
  END IF;
  IF EXISTS (SELECT 1 FROM plataforma.administradores WHERE user_id = p_user) THEN
    RAISE EXCEPTION 'A otro administrador no se lo gestiona desde la app.'
      USING ERRCODE = '42501', HINT = 'cuenta';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION plataforma._exigir_cuenta_gestionable(UUID) FROM PUBLIC, anon, authenticated;

-- Cerrar todas las sesiones: borra las sesiones (en cascada, sus pases de renovación). El pase de
-- acceso vigente vence solo, en ≤ 10 min (jwt_exp).
CREATE OR REPLACE FUNCTION plataforma.admin_cerrar_sesiones(p_user UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  n INTEGER;
BEGIN
  PERFORM plataforma._exigir_administrador();
  PERFORM plataforma._exigir_cuenta_gestionable(p_user);
  DELETE FROM auth.sessions WHERE user_id = p_user;
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM plataforma._auditar('sesiones_cerradas', p_user, jsonb_build_object('sesiones', n));
  RETURN n;
END;
$$;

-- Bloquear: GoTrue rechaza el login y la renovación de una cuenta con `banned_until` futuro. Se
-- cierran además sus sesiones, para que ⊥ siga adentro con lo que ya tenía.
CREATE OR REPLACE FUNCTION plataforma.admin_bloquear(p_user UUID, p_bloquear BOOLEAN)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM plataforma._exigir_administrador();
  PERFORM plataforma._exigir_cuenta_gestionable(p_user);
  UPDATE auth.users
  SET banned_until = CASE WHEN p_bloquear THEN 'infinity'::TIMESTAMPTZ ELSE NULL END,
      updated_at = now()
  WHERE id = p_user;
  IF p_bloquear THEN
    DELETE FROM auth.sessions WHERE user_id = p_user;
  END IF;
  PERFORM plataforma._auditar(CASE WHEN p_bloquear THEN 'cuenta_bloqueada' ELSE 'cuenta_desbloqueada' END,
    p_user);
END;
$$;

-- admin_usuarios con más datos: si es administrador y si está bloqueada. (Cambia el tipo de
-- retorno ∴ DROP + CREATE.)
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
  PERFORM plataforma._exigir_administrador();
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

CREATE OR REPLACE FUNCTION plataforma.admin_auditoria(p_limite INTEGER DEFAULT 100)
RETURNS SETOF plataforma.auditoria
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM plataforma._exigir_administrador();
  RETURN QUERY
  SELECT * FROM plataforma.auditoria
  ORDER BY cuando DESC, id DESC
  LIMIT least(greatest(coalesce(p_limite, 100), 1), 500);
END;
$$;

-- ── Permisos ─────────────────────────────────────────────────────────────────

REVOKE ALL ON FUNCTION plataforma.admin_cerrar_sesiones(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION plataforma.admin_bloquear(UUID, BOOLEAN) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION plataforma.admin_usuarios() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION plataforma.admin_auditoria(INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION plataforma.admin_cerrar_sesiones(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION plataforma.admin_bloquear(UUID, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION plataforma.admin_usuarios() TO authenticated;
GRANT EXECUTE ON FUNCTION plataforma.admin_auditoria(INTEGER) TO authenticated;

-- `_exigir_administrador` ⊥ necesita ser llamable directo por el cliente (las admin_* la llaman
-- como su dueño): se le quita el EXECUTE que le dio 20261007003512. Menos superficie.
REVOKE EXECUTE ON FUNCTION plataforma._exigir_administrador() FROM authenticated;

-- 🔴 Post-check: ninguna función SECURITY DEFINER de `plataforma` puede quedar sin search_path fijo
-- (sin él, un esquema creado por el atacante puede secuestrar los nombres que resuelve).
DO $$
DECLARE
  v_sueltas TEXT;
BEGIN
  SELECT string_agg(p.proname, ', ') INTO v_sueltas
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'plataforma' AND p.prosecdef
    AND NOT EXISTS (SELECT 1 FROM unnest(coalesce(p.proconfig, '{}')) c WHERE c LIKE 'search_path=%');
  IF v_sueltas IS NOT NULL THEN
    RAISE EXCEPTION 'Funciones SECURITY DEFINER de plataforma sin search_path: %', v_sueltas;
  END IF;
END $$;
