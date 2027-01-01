-- supabase/migrations-draft/antojo_ia.sql
-- ============================================================
-- antojo: carga por texto con IA. Cada persona usa su propia clave y sus propios modelos.
--
--   1. `claves_ia`: una clave por persona y proveedor, cifrada por la edge function `guardar-clave-ia`. La clave maestra
--      vive en los secretos del servidor (ANTOJO_CLAVE_MAESTRA_IA): con el texto cifrado solo no se puede hacer nada.
--   2. `modelos_ia`: los modelos que cada persona quiere usar, con uno predeterminado como mucho.
--   3. `elegir_modelo_ia`: cambia el predeterminado, todo o nada.
--   4. `borrar_mis_datos` se lleva también lo nuevo.
--   5. El consentimiento pasa a la versión 2: el texto nuevo cuenta qué se le manda al proveedor de IA. Todos lo aceptan
--      de nuevo. Es la misma que VERSION_DEL_CONSENTIMIENTO, en src/lib/consentimiento.ts: suben juntas.
--
-- REQUIERE: antojo_esquema y antojo_plan_y_eventos.
-- ============================================================

CREATE TABLE IF NOT EXISTS antojo.claves_ia (
  dueno UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  proveedor TEXT NOT NULL CHECK (proveedor IN ('openrouter', 'gemini', 'claude', 'grok')),
  cifrada TEXT NOT NULL CHECK (length(cifrada) <= 1000 AND cifrada ~ '^v1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{22,}$'),
  pista TEXT NOT NULL CHECK (pista ~ '^[!-~]{4}$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (dueno, proveedor)
);
COMMENT ON TABLE antojo.claves_ia IS 'Clave de cada persona para un proveedor de IA. La escribe la edge function guardar-clave-ia.';
COMMENT ON COLUMN antojo.claves_ia.cifrada IS 'AES-GCM, «v1.<iv>.<datos>», atada a dueno y proveedor. El CHECK impide guardar una clave sin cifrar por error.';
COMMENT ON COLUMN antojo.claves_ia.pista IS 'Los últimos 4 caracteres, para reconocerla en la pantalla.';

CREATE TABLE IF NOT EXISTS antojo.modelos_ia (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dueno UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  proveedor TEXT NOT NULL CHECK (proveedor IN ('openrouter', 'gemini', 'claude', 'grok')),
  modelo TEXT NOT NULL CHECK (length(modelo) <= 200 AND modelo ~ '^\S+$'),
  nombre TEXT CHECK (length(trim(nombre)) BETWEEN 1 AND 80),
  predeterminado BOOLEAN NOT NULL DEFAULT false,
  probado_en TIMESTAMPTZ CHECK (isfinite(probado_en)),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (dueno, proveedor, modelo),
  CONSTRAINT modelos_ia_barra_segun_proveedor CHECK ((strpos(modelo, '/') > 0) = (proveedor = 'openrouter'))
);
COMMENT ON TABLE antojo.modelos_ia IS 'Modelos de IA que cada persona cargó para interpretar lo que escribe.';
COMMENT ON COLUMN antojo.modelos_ia.modelo IS 'El id tal como lo pide el proveedor: con barra en OpenRouter, sin barra en los demás.';
COMMENT ON COLUMN antojo.modelos_ia.probado_en IS 'Última vez que contestó bien a probar-modelo-ia. NULL = sin probar.';
CREATE UNIQUE INDEX IF NOT EXISTS modelos_ia_un_predeterminado ON antojo.modelos_ia (dueno) WHERE predeterminado;

ALTER TABLE antojo.claves_ia ENABLE ROW LEVEL SECURITY;
ALTER TABLE antojo.modelos_ia ENABLE ROW LEVEL SECURITY;

-- Mismas reglas que en antojo_esquema.
DO $$
DECLARE
  c_puede CONSTANT TEXT := '(SELECT plataforma.has_app_access(''antojo'')) AND (SELECT antojo.mfa_cumplido())';
  c_consintio CONSTANT TEXT := '(SELECT antojo.consintio())';
  c_propio CONSTANT TEXT := 'dueno = (SELECT auth.uid())';
  t TEXT;
  v_accion TEXT;
  v_nombre TEXT;
  v_clausulas TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['claves_ia', 'modelos_ia'] LOOP
    EXECUTE format('REVOKE ALL ON antojo.%I FROM PUBLIC, anon, authenticated, service_role', t);
    FOREACH v_accion IN ARRAY '{select,insert,update,delete}'::text[] LOOP
      v_nombre := t || '_' || v_accion;
      v_clausulas := '';
      IF v_accion <> 'insert' THEN
        v_clausulas := format(' USING (%s AND %s)', c_propio, c_puede);
      END IF;
      IF v_accion IN ('insert', 'update') THEN
        v_clausulas := v_clausulas || format(' WITH CHECK (%s)', concat_ws(' AND ', c_propio, c_puede, c_consintio));
      END IF;
      EXECUTE format('DROP POLICY IF EXISTS %I ON antojo.%I', v_nombre, t);
      EXECUTE format('CREATE POLICY %I ON antojo.%I FOR %s TO authenticated%s', v_nombre, t, v_accion, v_clausulas);
      EXECUTE format('GRANT %s ON antojo.%I TO authenticated', v_accion, t);
    END LOOP;
    EXECUTE format('DROP TRIGGER IF EXISTS al_actualizar ON antojo.%I', t);
    EXECUTE format('CREATE TRIGGER al_actualizar BEFORE UPDATE ON antojo.%I FOR EACH ROW EXECUTE FUNCTION antojo.al_actualizar()', t);
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION antojo.consentimiento_version_vigente()
RETURNS INTEGER
LANGUAGE sql
IMMUTABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT 2;
$$;

CREATE OR REPLACE FUNCTION antojo.elegir_modelo_ia(p_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE v_yo UUID := auth.uid();
BEGIN
  PERFORM antojo.exigir_escritura();
  -- Traba los propios: si dos dispositivos eligen a la vez, el segundo espera y desmarca el del primero.
  PERFORM 1 FROM antojo.modelos_ia m WHERE m.dueno = v_yo ORDER BY m.id FOR UPDATE;
  UPDATE antojo.modelos_ia m SET predeterminado = false WHERE m.dueno = v_yo AND m.predeterminado AND m.id <> p_id;
  UPDATE antojo.modelos_ia m SET predeterminado = true WHERE m.dueno = v_yo AND m.id = p_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'no_existe' USING ERRCODE = '22023';
  END IF;
END $$;
COMMENT ON FUNCTION antojo.elegir_modelo_ia(UUID) IS 'Deja ese modelo propio como único predeterminado. Todo o nada.';
REVOKE ALL ON FUNCTION antojo.elegir_modelo_ia(UUID) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION antojo.elegir_modelo_ia(UUID) TO authenticated;

-- Igual a la de antojo_plan_y_eventos, más las dos tablas nuevas.
CREATE OR REPLACE FUNCTION antojo.borrar_mis_datos()
RETURNS VOID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE v_yo UUID := auth.uid();
BEGIN
  -- No pide consentimiento: quien lo retiró tiene que poder borrar.
  IF v_yo IS NULL OR NOT antojo.puede_usar() THEN
    RAISE EXCEPTION 'sin_acceso' USING ERRCODE = '42501';
  END IF;
  DELETE FROM antojo.registros WHERE dueno = v_yo;
  DELETE FROM antojo.plan WHERE dueno = v_yo;
  DELETE FROM antojo.eventos WHERE dueno = v_yo;
  DELETE FROM antojo.comidas WHERE dueno = v_yo;
  DELETE FROM antojo.alimentos WHERE dueno = v_yo;
  DELETE FROM antojo.dias WHERE dueno = v_yo;
  DELETE FROM antojo.sensaciones WHERE dueno = v_yo;
  DELETE FROM antojo.objetivos WHERE dueno = v_yo;
  DELETE FROM antojo.claves_ia WHERE dueno = v_yo;
  DELETE FROM antojo.modelos_ia WHERE dueno = v_yo;
  DELETE FROM antojo.preferencias WHERE dueno = v_yo;
END $$;

-- ── Control contra la base: si algo sobra o falta, no se aplica nada ─────────

DO $$
DECLARE v_mal TEXT;
BEGIN
  SELECT string_agg(relname, ', ') INTO v_mal FROM pg_class
  WHERE relnamespace = 'antojo'::regnamespace AND relkind IN ('r', 'p') AND NOT relrowsecurity;
  IF v_mal IS NOT NULL THEN RAISE EXCEPTION 'antojo: tablas sin RLS: %', v_mal; END IF;

  SELECT string_agg(tablename || '.' || policyname, ', ') INTO v_mal FROM pg_policies
  WHERE schemaname = 'antojo' AND tablename IN ('claves_ia', 'modelos_ia') AND (
    roles <> '{authenticated}' OR permissive <> 'PERMISSIVE'
    OR (qual IS NOT NULL AND NOT (qual ~ 'has_app_access' AND qual ~ 'mfa_cumplido' AND qual ~ 'auth\.uid'))
    OR (with_check IS NOT NULL AND NOT (with_check ~ 'has_app_access' AND with_check ~ 'mfa_cumplido' AND with_check ~ 'auth\.uid' AND with_check ~ 'consintio')));
  IF v_mal IS NOT NULL THEN RAISE EXCEPTION 'antojo: policies sin alguna de las reglas: %', v_mal; END IF;

  SELECT string_agg(r.rol || ' ' || v.accion || ' ' || c.relname, ', ') INTO v_mal
  FROM pg_class c
  CROSS JOIN (VALUES ('anon'), ('authenticated'), ('service_role')) r(rol)
  CROSS JOIN (VALUES ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'), ('TRIGGER')) v(accion)
  WHERE c.relnamespace = 'antojo'::regnamespace AND c.relkind IN ('r', 'p', 'v', 'm')
    AND has_table_privilege(r.rol, c.oid, v.accion)
    AND NOT (r.rol = 'authenticated' AND v.accion IN ('SELECT', 'INSERT', 'UPDATE', 'DELETE'));
  IF v_mal IS NOT NULL THEN RAISE EXCEPTION 'antojo: permisos de más sobre tablas: %', v_mal; END IF;

  SELECT string_agg(r.rol || ' ' || p.proname, ', ') INTO v_mal
  FROM pg_proc p CROSS JOIN (VALUES ('anon'), ('authenticated'), ('service_role')) r(rol)
  WHERE p.pronamespace = 'antojo'::regnamespace AND has_function_privilege(r.rol, p.oid, 'EXECUTE')
    AND (r.rol <> 'authenticated' OR p.prorettype = 'trigger'::regtype);
  IF v_mal IS NOT NULL THEN RAISE EXCEPTION 'antojo: permisos de más sobre funciones: %', v_mal; END IF;

  SELECT string_agg(p.proname, ', ') INTO v_mal FROM pg_proc p
  WHERE p.pronamespace = 'antojo'::regnamespace
    AND ((p.prosecdef AND p.proname <> 'mfa_cumplido') OR NOT coalesce(p.proconfig, '{}') @> ARRAY['search_path=""']);
  IF v_mal IS NOT NULL THEN RAISE EXCEPTION 'antojo: funciones SECURITY DEFINER de más o sin search_path vacío: %', v_mal; END IF;
END $$;

NOTIFY pgrst, 'reload schema';
