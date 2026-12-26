-- supabase/migrations-draft/plataforma_apps_e_invitaciones.sql
-- ============================================================
-- Fase 4 de la cuenta central: las apps como tabla (con su política de registro), quién
-- administra el acceso, y `plataforma` expuesto en la API para que `cuenta` lo use.
--
-- 🔗 guarnold-hub/docs/cuenta-central.md (fase 4) · guarnold-hub/docs/acceso-por-app.md
--
-- ## Qué cambia
--
-- 1. `plataforma.apps`: cada app con nombre, URL y `registro` ('invitacion' | 'abierto'). El CHECK
--    de `app_access.app` pasa a ser una FK: sumar una app = una fila, ⊥ una migración de CHECK.
-- 2. `plataforma.administradores`: quién puede otorgar/revocar acceso e invitar. Sin policies: solo
--    la lee el servidor de `cuenta` (service_role). Hoy, el owner (se carga a mano, ver abajo).
-- 3. `plataforma.exponer_esquema(text)`: AGREGA un esquema a `pgrst.db_schemas` en vez de
--    reescribir la lista entera, y descarta los que ⊥ existen.
--
--    🔴 Por qué: medido 2026-10-06, la migración de pivot reescribe la lista con `cv-formatter`
--    adentro; en una base donde ese esquema ⊥ existe (el stack efímero) PostgREST ⊥ arranca y se
--    cae la API de TODAS las apps (PGRST002). Y cada repo que reescribe la lista puede borrar el
--    esquema de otro. Desde acá, todo repo usa esta función.
-- 4. Expone `plataforma` (con la función de arriba). Lo visible para el cliente ya está acotado:
--    `app_access` solo las filas propias (RLS), `apps` de lectura, `administradores` nada.
--
-- ## Después de aplicar (owner, una vez)
--
--   insert into plataforma.administradores (user_id)
--   select id from auth.users where email = '<tu email>';
-- ============================================================

CREATE TABLE IF NOT EXISTS plataforma.apps (
  app TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  url TEXT NOT NULL,
  registro TEXT NOT NULL DEFAULT 'invitacion' CHECK (registro IN ('invitacion', 'abierto'))
);

COMMENT ON TABLE plataforma.apps IS
  'Las apps del proyecto. registro=abierto: cualquiera con cuenta se puede unir; invitacion: solo si un administrador le da acceso.';

INSERT INTO plataforma.apps (app, nombre, url, registro) VALUES
  ('guarnote', 'GuarNote', 'https://guarnote.guarnold.com.ar', 'invitacion'),
  ('pivot', 'Pivot', 'https://pivot.guarnold.com.ar', 'invitacion'),
  ('cv-formatter', 'CV', 'https://cv.guarnold.com.ar', 'invitacion')
ON CONFLICT (app) DO NOTHING;

-- app_access.app: el CHECK con la lista fija → FK a apps.
DO $$
DECLARE
  c TEXT;
BEGIN
  FOR c IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'plataforma.app_access'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%app%'
  LOOP
    EXECUTE format('ALTER TABLE plataforma.app_access DROP CONSTRAINT %I', c);
  END LOOP;
END $$;

ALTER TABLE plataforma.app_access DROP CONSTRAINT IF EXISTS app_access_app_fkey;
ALTER TABLE plataforma.app_access
  ADD CONSTRAINT app_access_app_fkey FOREIGN KEY (app) REFERENCES plataforma.apps (app);

ALTER TABLE plataforma.apps ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON plataforma.apps FROM PUBLIC, anon, authenticated;
GRANT SELECT ON plataforma.apps TO authenticated;
GRANT ALL ON plataforma.apps TO service_role;
DROP POLICY IF EXISTS "Las apps se pueden leer con sesión" ON plataforma.apps;
CREATE POLICY "Las apps se pueden leer con sesión" ON plataforma.apps
  FOR SELECT TO authenticated USING (true);

CREATE TABLE IF NOT EXISTS plataforma.administradores (
  user_id UUID PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  desde TIMESTAMPTZ NOT NULL DEFAULT now()
);
COMMENT ON TABLE plataforma.administradores IS
  'Quién administra el acceso a las apps (otorgar, revocar, invitar). Solo service_role.';
ALTER TABLE plataforma.administradores ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON plataforma.administradores FROM PUBLIC, anon, authenticated;
GRANT ALL ON plataforma.administradores TO service_role;
-- Sin policies: con RLS activa, nadie salvo service_role (que la saltea) la ve.

-- service_role administra app_access desde cuenta (otorgar / revocar).
GRANT ALL ON plataforma.app_access TO service_role;

-- ── exponer_esquema ──────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION plataforma.exponer_esquema(p_esquema TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actual TEXT;
  nueva TEXT;
BEGIN
  SELECT substr(cfg, length('pgrst.db_schemas=') + 1)
  INTO actual
  FROM pg_db_role_setting s
  JOIN pg_roles r ON r.oid = s.setrole
  CROSS JOIN LATERAL unnest(s.setconfig) AS cfg
  WHERE r.rolname = 'authenticator' AND s.setdatabase = 0 AND cfg LIKE 'pgrst.db_schemas=%';

  -- Mantiene el ORDEN (el primero es el esquema por defecto de PostgREST: `public` sigue primero),
  -- saca duplicados, y descarta los que ⊥ existen en esta base.
  SELECT string_agg(e, ', ' ORDER BY primera)
  INTO nueva
  FROM (
    SELECT trim(x) AS e, min(ord) AS primera
    FROM unnest(string_to_array(coalesce(actual, 'public, graphql_public'), ',') || p_esquema)
      WITH ORDINALITY AS t(x, ord)
    WHERE trim(x) <> ''
    GROUP BY trim(x)
  ) l
  WHERE EXISTS (SELECT 1 FROM pg_namespace n WHERE n.nspname = l.e);

  EXECUTE format('ALTER ROLE authenticator SET pgrst.db_schemas = %L', nueva);
  PERFORM pg_notify('pgrst', 'reload config');
  RETURN nueva;
END;
$$;

COMMENT ON FUNCTION plataforma.exponer_esquema(TEXT) IS
  'Agrega un esquema a pgrst.db_schemas sin pisar los de otras apps y descartando los inexistentes. Usar en vez de ALTER ROLE ... SET pgrst.db_schemas.';
REVOKE ALL ON FUNCTION plataforma.exponer_esquema(TEXT) FROM PUBLIC, anon, authenticated;

SELECT plataforma.exponer_esquema('plataforma');
