-- supabase/migrations-draft/plataforma_acceso_por_app.sql
-- ============================================================
-- Esquema `plataforma`: QUIEN tiene acceso a QUE app del proyecto "Guarnold Main".
--
-- ## El problema, medido (2026-09-23/27, por el owner contra la base)
--
-- El proyecto es COMPARTIDO por varias apps (guarnote, pivot, cv-formatter), cada una en su esquema,
-- con UN solo Supabase Auth. Hasta hoy, "tener cuenta" = "tener acceso a todas":
--   · guarnote colgaba 2 triggers de auth.users y le daba el rol `member` a TODA cuenta nueva.
--   · cv-formatter deja escribir a cualquier `authenticated`.
-- ∴ una cuenta creada para pivot (con contraseña publicada) entraba a GuarNote y editaba el CV.
--
-- ## El modelo ("cuenta de Google")
--
-- auth.users IDENTIFICA. `plataforma.app_access` dice a QUE apps entra cada uno. Los ROLES dentro
-- de cada app viven en el esquema de esa app, y ninguna app asigna roles en otra.
-- Doc canonico: guarnold-hub/docs/acceso-por-app.md.
--
-- ## Donde vive esta migracion
--
-- `plataforma` ⊥ es de ninguna app, pero el unico repo con flujo de migraciones + stack efimero es
-- este. Vive aca hasta que exista un repo propio del proyecto; el doc del hub lo dice.
--
-- ## Decisiones
--
-- - El alta de un usuario ⊥ escribe acá. Otorgar acceso es EXPLICITO: service_role / migracion /
--   edge function de la app. ⊥ se lee `raw_user_meta_data`: la escribe el cliente en signUp.
-- - Ninguna policy de escritura: con RLS activa, sin policy = denegado. El cliente solo lee lo suyo.
-- - Revocar = `revoked_at`, ⊥ DELETE: queda el rastro de quien tuvo acceso.
-- - `has_app_access()` es SECURITY DEFINER para que las policies de cada app la usen sin necesitar
--   SELECT sobre la tabla.
-- ============================================================

CREATE SCHEMA IF NOT EXISTS plataforma;

COMMENT ON SCHEMA plataforma IS
  'Transversal a todas las apps del proyecto (⊥ de ninguna). Acceso por app. Ver guarnold-hub/docs/acceso-por-app.md.';

REVOKE ALL ON SCHEMA plataforma FROM PUBLIC;
-- USAGE lo necesitan los roles que EVALUAN policies que llaman a has_app_access().
GRANT USAGE ON SCHEMA plataforma TO anon, authenticated, service_role;

CREATE TABLE IF NOT EXISTS plataforma.app_access (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  app TEXT NOT NULL CHECK (app IN ('guarnote', 'pivot', 'cv-formatter')),
  granted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  granted_by UUID REFERENCES auth.users(id) ON DELETE SET NULL, -- NULL = migracion/sistema
  revoked_at TIMESTAMPTZ, -- NULL = vigente
  nota TEXT,
  PRIMARY KEY (user_id, app)
);

COMMENT ON TABLE plataforma.app_access IS
  'Que usuario puede usar que app. Tener cuenta en auth.users ⊥ da acceso a ninguna. Los roles de cada app viven en su esquema.';
COMMENT ON COLUMN plataforma.app_access.app IS
  'Nombre del esquema de la app. App nueva → migracion que amplie este CHECK.';

CREATE INDEX IF NOT EXISTS app_access_app_idx ON plataforma.app_access(app);
CREATE INDEX IF NOT EXISTS app_access_granted_by_idx ON plataforma.app_access(granted_by);

ALTER TABLE plataforma.app_access ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON plataforma.app_access FROM PUBLIC, anon, authenticated;
GRANT SELECT ON plataforma.app_access TO authenticated;
GRANT ALL ON plataforma.app_access TO service_role;

DROP POLICY IF EXISTS "Cada usuario lee sus propios accesos" ON plataforma.app_access;
CREATE POLICY "Cada usuario lee sus propios accesos"
ON plataforma.app_access
FOR SELECT
TO authenticated
USING ((SELECT auth.uid()) = user_id);

CREATE OR REPLACE FUNCTION plataforma.has_app_access(p_app TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = plataforma, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM plataforma.app_access a
    WHERE a.user_id = auth.uid()
      AND a.app = p_app
      AND a.revoked_at IS NULL
  );
$$;

COMMENT ON FUNCTION plataforma.has_app_access(TEXT) IS
  'true si auth.uid() tiene acceso vigente a la app. Usar en las policies de cada app. Sin sesion → false.';

-- PUBLIC tiene EXECUTE por defecto: se revoca y se otorga nominal. anon incluido a proposito: una
-- policy que la llame evaluada sin sesion ! dar false, ⊥ "permission denied".
REVOKE ALL ON FUNCTION plataforma.has_app_access(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION plataforma.has_app_access(TEXT) TO anon, authenticated, service_role;

DO $$
BEGIN
  ALTER FUNCTION plataforma.has_app_access(TEXT) OWNER TO postgres;
EXCEPTION WHEN insufficient_privilege THEN
  RAISE WARNING '⊥ se pudo fijar el owner de plataforma.has_app_access(): %', SQLERRM;
END $$;

-- ============================================================
-- Backfill: reproducir el acceso EFECTIVO de hoy, ⊥ uno nuevo. Nadie pierde nada al aplicar.
--   · guarnote     → quien tenga hoy un rol de guarnote (eso es lo que da acceso real).
--   · pivot, cv-formatter → hoy cualquier cuenta entra ∴ todas las existentes.
-- Medido: auth.users tiene 1 usuario (el owner). ON CONFLICT ∴ reaplicar ⊥ duplica.
-- ============================================================

-- Ya corrió en producción (ahí existe guarnote.user_roles). En una base sin guarnote
-- (stack local de guarnold-id) no hay nada que migrar: el bloque se saltea.
DO $$
BEGIN
  IF to_regclass('guarnote.user_roles') IS NOT NULL THEN
    EXECUTE $q$
      INSERT INTO plataforma.app_access (user_id, app, nota)
      SELECT DISTINCT ur.user_id, 'guarnote', 'backfill: tenia rol en guarnote'
      FROM guarnote.user_roles ur
      ON CONFLICT (user_id, app) DO NOTHING
    $q$;
  END IF;
END $$;

INSERT INTO plataforma.app_access (user_id, app, nota)
SELECT u.id, a.app, 'backfill: cuenta previa al acceso por app'
FROM auth.users u
CROSS JOIN (VALUES ('pivot'), ('cv-formatter')) AS a(app)
ON CONFLICT (user_id, app) DO NOTHING;

NOTIFY pgrst, 'reload schema';
