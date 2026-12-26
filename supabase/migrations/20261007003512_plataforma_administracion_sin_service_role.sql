-- supabase/migrations-draft/plataforma_administracion_sin_service_role.sql
-- ============================================================
-- La administración del acceso SIN `service_role`, y la configuración de `cuenta` en la base.
--
-- 🔗 guarnold-hub/docs/cuenta-central.md (fase 4) · guarnold-hub/docs/acceso-por-app.md
--
-- ## Por qué
--
-- La versión anterior (20261006222910) hacía que el servidor de `cuenta` administrara con la clave
-- `service_role`. Esa clave SALTEA todo el RLS de TODO el proyecto (las 3 apps): guardada en
-- Netlify, una filtración (un log, un deploy preview, una dependencia comprometida) es control total
-- de la base. ⊥ se acepta.
--
-- Desde acá, cada acción de administración es una función de la base que corre con el pase DEL
-- PROPIO administrador y verifica ADENTRO:
--   1. que quien llama esté en `plataforma.administradores`;
--   2. que haya entrado con el segundo paso (`aal2`): una contraseña robada sola ⊥ administra.
-- El servidor de `cuenta` ⊥ tiene ninguna clave con más poder que la pública.
--
-- ## Qué cambia
--
-- 1. Funciones de administración: `admin_usuarios`, `admin_dar_acceso`, `admin_invitar`,
--    `admin_configurar`. Y `es_administrador()` y `unirme(app)` para cualquier usuario.
-- 2. Invitaciones como FILAS (`plataforma.invitaciones`), ⊥ con la API de admin de Supabase (que
--    exige `service_role`): al confirmar su email, la cuenta nueva recibe el acceso (trigger en
--    `auth.users`). El mail de invitación lo manda `cuenta` por Resend, o el admin copia el link.
-- 3. `plataforma.configuracion` (una fila): los orígenes de las apps que pueden pedir sesión a
--    `cuenta` y el remitente de los avisos. Se editan desde `cuenta` → Administración, ⊥ con
--    variables de entorno. `config_publica()` los lee sin sesión: el servidor los necesita para
--    chequear el Origin de un POST /entrar, cuando todavía ⊥ hay usuario. ⊥ son secretos.
-- 4. Se le quitan a `service_role` los permisos que le había dado 20261006222910.
-- ============================================================

-- ── Quién llama ──────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION plataforma.es_administrador()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM plataforma.administradores WHERE user_id = (SELECT auth.uid())
  );
$$;
COMMENT ON FUNCTION plataforma.es_administrador() IS
  'Si quien llama administra las apps. Solo dice eso de SÍ MISMO (⊥ recibe un id).';

-- Las funciones de administración empiezan llamando a esta. Los errores llevan HINT 'cuenta': el
-- servidor de `cuenta` muestra solo esos mensajes; el resto de los errores de la base ⊥.
CREATE OR REPLACE FUNCTION plataforma._exigir_administrador()
RETURNS VOID
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT plataforma.es_administrador() THEN
    RAISE EXCEPTION 'Solo para quien administra las apps.'
      USING ERRCODE = '42501', HINT = 'cuenta';
  END IF;
  IF coalesce((SELECT auth.jwt()) ->> 'aal', '') <> 'aal2' THEN
    RAISE EXCEPTION 'Para administrar tenés que haber entrado con el código de verificación (activalo en Mi cuenta).'
      USING ERRCODE = '42501', HINT = 'cuenta';
  END IF;
END;
$$;

-- ── Invitaciones ─────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS plataforma.invitaciones (
  email TEXT NOT NULL CHECK (email = lower(email) AND email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  app TEXT NOT NULL REFERENCES plataforma.apps (app),
  invitada_por UUID REFERENCES auth.users (id) ON DELETE SET NULL,
  creada TIMESTAMPTZ NOT NULL DEFAULT now(),
  usada TIMESTAMPTZ,
  PRIMARY KEY (email, app)
);
COMMENT ON TABLE plataforma.invitaciones IS
  'Acceso pendiente para un email sin cuenta. Se cumple cuando esa cuenta CONFIRMA su email (trigger en auth.users). Solo por las funciones admin_*.';
ALTER TABLE plataforma.invitaciones ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON plataforma.invitaciones FROM PUBLIC, anon, authenticated, service_role;
-- Sin policies: se toca solo desde funciones SECURITY DEFINER.

-- 🔴 Solo con email CONFIRMADO: si alcanzara con registrarse, cualquiera que adivine el email
-- invitado se queda con el acceso. Google/GitHub llegan con el email ya confirmado.
CREATE OR REPLACE FUNCTION plataforma._cumplir_invitaciones()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.email_confirmed_at IS NULL OR NEW.email IS NULL THEN
    RETURN NEW;
  END IF;
  BEGIN
    INSERT INTO plataforma.app_access (user_id, app, granted_by, nota)
    SELECT NEW.id, i.app, i.invitada_por, 'invitación'
    FROM plataforma.invitaciones i
    WHERE i.email = lower(NEW.email) AND i.usada IS NULL
    ON CONFLICT (user_id, app) DO NOTHING;

    UPDATE plataforma.invitaciones SET usada = now()
    WHERE email = lower(NEW.email) AND usada IS NULL;
  EXCEPTION WHEN OTHERS THEN
    -- Un fallo acá ⊥ puede frenar el alta o el login de nadie: se registra y sigue.
    RAISE WARNING 'plataforma._cumplir_invitaciones(%): %', NEW.id, SQLERRM;
  END;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION plataforma._cumplir_invitaciones() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS plataforma_cumplir_invitaciones ON auth.users;
CREATE TRIGGER plataforma_cumplir_invitaciones
  AFTER INSERT OR UPDATE OF email_confirmed_at ON auth.users
  FOR EACH ROW EXECUTE FUNCTION plataforma._cumplir_invitaciones();

-- ── Configuración de `cuenta` ────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS plataforma.configuracion (
  id BOOLEAN PRIMARY KEY DEFAULT true CHECK (id),
  -- 🔴 Orígenes EXACTOS (esquema://host[:puerto]), ⊥ comodines: cada uno puede pedirle a `cuenta`
  -- un pase con la cookie del usuario. Un dominio que ⊥ sea nuestro jamás va acá. El formato lo
  -- valida `admin_configurar` (el único que escribe: un CHECK ⊥ admite subconsultas sobre arrays).
  origenes_apps TEXT[] NOT NULL DEFAULT '{}',
  avisos_remitente TEXT NOT NULL DEFAULT 'Guarnold ID <avisos@guarnold.com.ar>'
    CHECK (avisos_remitente ~ '^[^<>@]*<?[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+>?$'),
  actualizada TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizada_por UUID REFERENCES auth.users (id) ON DELETE SET NULL
);
COMMENT ON TABLE plataforma.configuracion IS
  'Una sola fila: la configuración de id.guarnold.com.ar. Se edita con admin_configurar, se lee con config_publica.';
INSERT INTO plataforma.configuracion (id) VALUES (true) ON CONFLICT (id) DO NOTHING;
ALTER TABLE plataforma.configuracion ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON plataforma.configuracion FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION plataforma.config_publica()
RETURNS JSON
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT json_build_object('origenes_apps', origenes_apps, 'avisos_remitente', avisos_remitente)
  FROM plataforma.configuracion WHERE id;
$$;
COMMENT ON FUNCTION plataforma.config_publica() IS
  'Lo que el servidor de cuenta necesita ANTES de que haya usuario (chequear el Origin). ⊥ secreto.';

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
  RETURN plataforma.config_publica();
END;
$$;

-- ── Administración del acceso ────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION plataforma.admin_usuarios()
RETURNS TABLE (
  id UUID,
  email TEXT,
  creado TIMESTAMPTZ,
  ultimo_ingreso TIMESTAMPTZ,
  apps TEXT[]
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
         coalesce(array_agg(a.app ORDER BY a.app) FILTER (WHERE a.app IS NOT NULL), '{}')
  FROM auth.users u
  LEFT JOIN plataforma.app_access a ON a.user_id = u.id AND a.revoked_at IS NULL
  WHERE u.deleted_at IS NULL
  GROUP BY u.id
  ORDER BY u.email;
END;
$$;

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
  IF p_dar THEN
    INSERT INTO plataforma.app_access (user_id, app, granted_by, nota)
    VALUES (p_user, p_app, (SELECT auth.uid()), 'otorgado desde cuenta')
    ON CONFLICT (user_id, app) DO UPDATE
      SET revoked_at = NULL, granted_at = now(), granted_by = EXCLUDED.granted_by, nota = EXCLUDED.nota;
  ELSE
    UPDATE plataforma.app_access SET revoked_at = now()
    WHERE user_id = p_user AND app = p_app AND revoked_at IS NULL;
  END IF;
END;
$$;

-- 'acceso': el email ya tenía cuenta y ya puede entrar. 'invitado': queda pendiente hasta que se
-- registre y confirme el email.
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
  RETURN 'invitado';
END;
$$;

-- ── Registro abierto ─────────────────────────────────────────────────────────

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
END;
$$;

-- ── Permisos ─────────────────────────────────────────────────────────────────

REVOKE ALL ON FUNCTION plataforma._exigir_administrador() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION plataforma.es_administrador() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION plataforma.admin_configurar(TEXT[], TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION plataforma.admin_usuarios() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION plataforma.admin_dar_acceso(UUID, TEXT, BOOLEAN) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION plataforma.admin_invitar(TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION plataforma.unirme(TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION plataforma.config_publica() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION plataforma._exigir_administrador() TO authenticated;
GRANT EXECUTE ON FUNCTION plataforma.es_administrador() TO authenticated;
GRANT EXECUTE ON FUNCTION plataforma.admin_configurar(TEXT[], TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION plataforma.admin_usuarios() TO authenticated;
GRANT EXECUTE ON FUNCTION plataforma.admin_dar_acceso(UUID, TEXT, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION plataforma.admin_invitar(TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION plataforma.unirme(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION plataforma.config_publica() TO anon, authenticated;

-- Lo que 20261006222910 le había dado a service_role para que `cuenta` administrara. Nadie lo usa.
REVOKE ALL ON plataforma.administradores FROM service_role;
REVOKE INSERT, UPDATE, DELETE ON plataforma.app_access FROM service_role;
REVOKE INSERT, UPDATE, DELETE ON plataforma.apps FROM service_role;

COMMENT ON TABLE plataforma.administradores IS
  'Quién administra el acceso a las apps. Se carga a mano (SQL del owner). La leen solo funciones SECURITY DEFINER.';
