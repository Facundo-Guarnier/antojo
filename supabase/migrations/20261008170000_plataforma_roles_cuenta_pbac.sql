-- ============================================================
-- Roles de CUENTA con PBAC: permisos atómicos, ⊥ chequeos por rol.
--
-- 🔗 guarnold-hub/docs/cuenta-central.md · guarnold-hub/base-proyectos/docs/guides/pbac.md
--
-- ## El problema
--
-- «Administrador» era UNA lista plana (`plataforma.administradores`): estar o no estar. Y cada
-- función `admin_*` preguntaba «¿es administrador?», ⊥ «¿puede hacer ESTO?». Además la palabra
-- «admin» ya significa otra cosa dentro de cada app (el admin de GuarNote, el editor de Pivot…):
-- eso es un rol DE LA APP y vive en el esquema de la app. Mezclarlos es como se otorga de más.
--
-- ## El modelo
--
-- | Nivel | Dónde vive | Ejemplo |
-- |---|---|---|
-- | Rol de CUENTA (Guarnold ID) | `plataforma.roles_cuenta`, prefijo **`cuenta_`** | `cuenta_superadmin`, `cuenta_usuario` |
-- | Permiso de CUENTA | `plataforma.permisos`, prefijo **`cuenta:`** | `cuenta:invitar` |
-- | Rol de una APP | esquema de la app | `member`, `editor` — ⊥ se tocan acá |
--
-- - `cuenta_superadmin`: TODOS los permisos de cuenta. Gestiona a TODOS los usuarios.
-- - `cuenta_usuario`: el usuario común. Es IMPLÍCITO (quien ⊥ tiene fila en `administradores`),
--   ⊥ se asigna, y ⊥ tiene permisos de cuenta. Que sea admin DENTRO de una app es otra cosa.
-- - El código ⊥ pregunta por rol: cada `admin_*` exige SU permiso (`_exigir_permiso`).
-- - Roles y permisos se tocan solo por SQL directo (igual que `administradores`): ⊥ API.
--
-- ## Lo que NO cambia
--
-- `plataforma.administradores` sigue siendo la tabla de asignaciones (ahora con `rol`; default
-- `cuenta_superadmin` ∴ las filas y los INSERT de hoy valen igual). Sigue su blindaje, la
-- auditoría y TODAS las exigencias de `_exigir_administrador`: aal2, factor TOTP verificado
-- ANTERIOR al rol, y código reciente (5 min) para lo sensible.
-- ============================================================

-- ── Catálogo ─────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS plataforma.permisos (
  permiso TEXT PRIMARY KEY CHECK (permiso ~ '^cuenta:[a-z_]+$'),
  descripcion TEXT NOT NULL
);
COMMENT ON TABLE plataforma.permisos IS
  'Permisos atómicos de la CUENTA (Guarnold ID), prefijo cuenta:. ⊥ son permisos de las apps.';

CREATE TABLE IF NOT EXISTS plataforma.roles_cuenta (
  rol TEXT PRIMARY KEY CHECK (rol ~ '^cuenta_[a-z_]+$'),
  descripcion TEXT NOT NULL,
  asignable BOOLEAN NOT NULL
);
COMMENT ON TABLE plataforma.roles_cuenta IS
  'Roles de la CUENTA, prefijo cuenta_ (⊥ se confunden con los roles de las apps). asignable=false: rol implícito, ⊥ se da a nadie.';

CREATE TABLE IF NOT EXISTS plataforma.rol_permisos (
  rol TEXT NOT NULL REFERENCES plataforma.roles_cuenta (rol) ON DELETE CASCADE,
  permiso TEXT NOT NULL REFERENCES plataforma.permisos (permiso) ON DELETE CASCADE,
  PRIMARY KEY (rol, permiso)
);

INSERT INTO plataforma.permisos (permiso, descripcion) VALUES
  ('cuenta:ver_usuarios', 'Listar las cuentas y a qué apps entran'),
  ('cuenta:invitar', 'Invitar un email (único camino para crear una cuenta nueva)'),
  ('cuenta:dar_acceso', 'Dar o quitar el acceso de una cuenta a una app'),
  ('cuenta:bloquear', 'Bloquear o desbloquear una cuenta'),
  ('cuenta:cerrar_sesiones', 'Cerrar las sesiones de una cuenta'),
  ('cuenta:ver_auditoria', 'Leer el registro de auditoría'),
  ('cuenta:configurar', 'Cambiar los orígenes de las apps y el remitente de los avisos'),
  ('cuenta:gestionar_roles', 'Dar o quitar roles de cuenta (hoy solo por SQL directo)')
ON CONFLICT (permiso) DO NOTHING;

INSERT INTO plataforma.roles_cuenta (rol, descripcion, asignable) VALUES
  ('cuenta_superadmin', 'Gestiona TODAS las cuentas: invitar, accesos, bloqueos, sesiones, auditoría, configuración', true),
  ('cuenta_usuario', 'Usuario común de Guarnold ID. Implícito: ⊥ se asigna y ⊥ tiene permisos de cuenta. Ser admin dentro de una app es otra cosa.', false)
ON CONFLICT (rol) DO NOTHING;

INSERT INTO plataforma.rol_permisos (rol, permiso)
SELECT 'cuenta_superadmin', permiso FROM plataforma.permisos
ON CONFLICT DO NOTHING;

ALTER TABLE plataforma.permisos ENABLE ROW LEVEL SECURITY;
ALTER TABLE plataforma.roles_cuenta ENABLE ROW LEVEL SECURITY;
ALTER TABLE plataforma.rol_permisos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON plataforma.permisos, plataforma.roles_cuenta, plataforma.rol_permisos
  FROM PUBLIC, anon, authenticated, service_role;
-- Sin policies: se leen solo por funciones SECURITY DEFINER.

-- ── Asignaciones: administradores.rol ────────────────────────────────────────

ALTER TABLE plataforma.administradores
  ADD COLUMN IF NOT EXISTS rol TEXT NOT NULL DEFAULT 'cuenta_superadmin'
  REFERENCES plataforma.roles_cuenta (rol);
COMMENT ON COLUMN plataforma.administradores.rol IS
  'Rol de cuenta asignado (solo roles asignables). Default cuenta_superadmin: las filas previas a los roles eran todas superadmin.';

CREATE OR REPLACE FUNCTION plataforma._validar_rol_asignable()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM plataforma.roles_cuenta WHERE rol = NEW.rol AND asignable) THEN
    RAISE EXCEPTION 'El rol % ⊥ se asigna (es implícito).', NEW.rol USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION plataforma._validar_rol_asignable() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS validar_rol_asignable ON plataforma.administradores;
CREATE TRIGGER validar_rol_asignable
  BEFORE INSERT OR UPDATE OF rol ON plataforma.administradores
  FOR EACH ROW EXECUTE FUNCTION plataforma._validar_rol_asignable();

-- ── Preguntar por PERMISOS, ⊥ por rol ────────────────────────────────────────

CREATE OR REPLACE FUNCTION plataforma.tiene_permiso(p_permiso TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM plataforma.administradores a
    JOIN plataforma.rol_permisos rp ON rp.rol = a.rol
    WHERE a.user_id = (SELECT auth.uid()) AND rp.permiso = p_permiso
  );
$$;
COMMENT ON FUNCTION plataforma.tiene_permiso(TEXT) IS
  'Si quien llama tiene ese permiso de cuenta. Solo dice eso de SÍ MISMO. Es UX/consulta: el guard real es _exigir_permiso.';

CREATE OR REPLACE FUNCTION plataforma.mis_permisos()
RETURNS TEXT[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT coalesce(array_agg(DISTINCT rp.permiso ORDER BY rp.permiso), '{}')
  FROM plataforma.administradores a
  JOIN plataforma.rol_permisos rp ON rp.rol = a.rol
  WHERE a.user_id = (SELECT auth.uid());
$$;
COMMENT ON FUNCTION plataforma.mis_permisos() IS
  'Los permisos de cuenta de quien llama (para que la UI muestre solo lo que puede usar).';

-- El guard. Mismas exigencias que `_exigir_administrador` (aal2, TOTP anterior al rol, código
-- reciente) pero atadas al PERMISO: el factor tiene que ser anterior a la asignación que lo otorga.
CREATE OR REPLACE FUNCTION plataforma._exigir_permiso(p_permiso TEXT, p_reciente BOOLEAN DEFAULT true)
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
  IF NOT plataforma.tiene_permiso(p_permiso) THEN
    RAISE EXCEPTION 'No tenés permiso para hacer esto.'
      USING ERRCODE = '42501', HINT = 'cuenta';
  END IF;
  IF coalesce((SELECT auth.jwt()) ->> 'aal', '') <> 'aal2' THEN
    RAISE EXCEPTION 'Para administrar tenés que haber entrado con el código de verificación (activalo en Mi cuenta).'
      USING ERRCODE = '42501', HINT = 'cuenta';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM auth.sessions s
    JOIN auth.mfa_factors f ON f.id = s.factor_id
    JOIN plataforma.administradores a ON a.user_id = s.user_id
    JOIN plataforma.rol_permisos rp ON rp.rol = a.rol AND rp.permiso = p_permiso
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
    RAISE EXCEPTION 'Para esto ingresá un código de verificación nuevo.'
      USING ERRCODE = '42501', HINT = 'cuenta', DETAIL = 'reverificar';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION plataforma._exigir_permiso(TEXT, BOOLEAN) FROM PUBLIC, anon, authenticated;

-- El guard viejo queda como el MÁS ALTO (gestionar roles): ninguna función lo llama ya; existe
-- para ⊥ romper a quien lo nombre (tests de privilegios) y ⊥ como atajo a un permiso menor.
CREATE OR REPLACE FUNCTION plataforma._exigir_administrador(p_reciente BOOLEAN DEFAULT true)
RETURNS VOID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT plataforma._exigir_permiso('cuenta:gestionar_roles', p_reciente);
$$;
REVOKE ALL ON FUNCTION plataforma._exigir_administrador(BOOLEAN) FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION plataforma.tiene_permiso(TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION plataforma.mis_permisos() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION plataforma.tiene_permiso(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION plataforma.mis_permisos() TO authenticated;

-- ── Cada acción exige SU permiso (definiciones tomadas de la base, cambiando solo el guard) ──

-- admin_auditoria → cuenta:ver_auditoria
CREATE OR REPLACE FUNCTION plataforma.admin_auditoria(p_limite integer DEFAULT 100)
 RETURNS SETOF plataforma.auditoria
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  PERFORM plataforma._exigir_permiso('cuenta:ver_auditoria', false);
  RETURN QUERY
  SELECT * FROM plataforma.auditoria
  ORDER BY cuando DESC, id DESC
  LIMIT least(greatest(coalesce(p_limite, 100), 1), 500);
END;
$function$;

-- admin_bloquear → cuenta:bloquear
CREATE OR REPLACE FUNCTION plataforma.admin_bloquear(p_user uuid, p_bloquear boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  PERFORM plataforma._exigir_permiso('cuenta:bloquear');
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
$function$;

-- admin_cerrar_sesiones → cuenta:cerrar_sesiones
CREATE OR REPLACE FUNCTION plataforma.admin_cerrar_sesiones(p_user uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  n INTEGER;
BEGIN
  PERFORM plataforma._exigir_permiso('cuenta:cerrar_sesiones');
  PERFORM plataforma._exigir_cuenta_gestionable(p_user);
  DELETE FROM auth.sessions WHERE user_id = p_user;
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM plataforma._auditar('sesiones_cerradas', p_user, jsonb_build_object('sesiones', n));
  RETURN n;
END;
$function$;

-- admin_configurar → cuenta:configurar
CREATE OR REPLACE FUNCTION plataforma.admin_configurar(p_origenes_apps text[], p_avisos_remitente text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  o TEXT;
  limpios TEXT[] := '{}';
  v_antes JSON := plataforma.config_publica();
BEGIN
  PERFORM plataforma._exigir_permiso('cuenta:configurar');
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
$function$;

-- admin_dar_acceso → cuenta:dar_acceso
CREATE OR REPLACE FUNCTION plataforma.admin_dar_acceso(p_user uuid, p_app text, p_dar boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  PERFORM plataforma._exigir_permiso('cuenta:dar_acceso');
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
$function$;

-- admin_invitar → cuenta:invitar
CREATE OR REPLACE FUNCTION plataforma.admin_invitar(p_email text, p_app text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_email TEXT := lower(trim(p_email));
  v_user UUID;
BEGIN
  PERFORM plataforma._exigir_permiso('cuenta:invitar');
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
$function$;

-- admin_usuarios → cuenta:ver_usuarios
CREATE OR REPLACE FUNCTION plataforma.admin_usuarios()
 RETURNS TABLE(id uuid, email text, creado timestamp with time zone, ultimo_ingreso timestamp with time zone, apps text[], es_admin boolean, bloqueado boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  PERFORM plataforma._exigir_permiso('cuenta:ver_usuarios', false);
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
$function$;
