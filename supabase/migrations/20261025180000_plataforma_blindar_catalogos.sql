-- ============================================================
-- 🔴 Blindaje y auditoría de los catálogos de la plataforma (auditoría del ecosistema 2026-10-25, H6).
--
-- `administradores` ya tenía su disparador (_blindar_administradores): bloquea cambios desde la API y
-- audita TODO cambio, aunque venga por SQL directo. El resto de las tablas que deciden quién puede qué
-- ⊥: un INSERT por SQL directo (panel, service_role, migración maliciosa) en `rol_permisos` o
-- `app_access` ⊥ dejaba rastro — una puerta trasera invisible. Prioridad del owner: integridad.
--
-- Dos niveles, según quién escribe cada tabla HOY (relevado: grep de escrituras en las migraciones):
--   A. Catálogos que solo cambian por migración: permisos, rol_permisos, roles_cuenta, apps.
--      → bloqueados desde la API + toda escritura auditada (igual que administradores).
--   B. Tablas que escriben funciones de la API que YA auditan su acción: configuracion, app_access.
--      → se audita solo la escritura que llega POR FUERA de la API (la de la API ya deja su registro
--        semántico: 'configuracion', 'acceso_dado'…; auditarla dos veces sería ruido).
-- TRUNCATE: bloqueado desde la API y auditado en todas.
-- ============================================================

CREATE OR REPLACE FUNCTION plataforma._blindar_catalogo()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF plataforma._desde_la_api() THEN
    RAISE EXCEPTION 'El catálogo % de la plataforma solo se cambia por migración.', TG_TABLE_NAME
      USING ERRCODE = '42501';
  END IF;
  IF TG_LEVEL = 'STATEMENT' THEN  -- TRUNCATE
    PERFORM plataforma._auditar('catalogo_' || TG_TABLE_NAME, NULL, jsonb_build_object('op', TG_OP));
    RETURN NULL;
  END IF;
  PERFORM plataforma._auditar('catalogo_' || TG_TABLE_NAME, NULL, jsonb_strip_nulls(jsonb_build_object(
    'op', TG_OP,
    'antes', CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END,
    'despues', CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END)));
  RETURN coalesce(NEW, OLD);
END $$;
REVOKE ALL ON FUNCTION plataforma._blindar_catalogo() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION plataforma._auditar_fuera_de_la_api()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_fila JSONB := to_jsonb(coalesce(NEW, OLD));
BEGIN
  IF TG_LEVEL = 'STATEMENT' THEN  -- TRUNCATE
    IF plataforma._desde_la_api() THEN
      RAISE EXCEPTION 'TRUNCATE de % ⊥ está permitido.', TG_TABLE_NAME USING ERRCODE = '42501';
    END IF;
    PERFORM plataforma._auditar('sql_directo_' || TG_TABLE_NAME, NULL, jsonb_build_object('op', TG_OP));
    RETURN NULL;
  END IF;
  -- Desde la API solo se llega por las funciones de la plataforma, que auditan su propia acción.
  IF NOT plataforma._desde_la_api() THEN
    PERFORM plataforma._auditar('sql_directo_' || TG_TABLE_NAME,
      CASE WHEN v_fila ? 'user_id' THEN (v_fila ->> 'user_id')::uuid END,
      jsonb_strip_nulls(jsonb_build_object(
        'op', TG_OP,
        'antes', CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END,
        'despues', CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END)));
  END IF;
  RETURN coalesce(NEW, OLD);
END $$;
REVOKE ALL ON FUNCTION plataforma._auditar_fuera_de_la_api() FROM PUBLIC, anon, authenticated;

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['permisos', 'rol_permisos', 'roles_cuenta', 'apps'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS blindar_catalogo ON plataforma.%I', t);
    EXECUTE format('CREATE TRIGGER blindar_catalogo BEFORE INSERT OR UPDATE OR DELETE ON plataforma.%I
                    FOR EACH ROW EXECUTE FUNCTION plataforma._blindar_catalogo()', t);
    EXECUTE format('DROP TRIGGER IF EXISTS blindar_catalogo_truncate ON plataforma.%I', t);
    EXECUTE format('CREATE TRIGGER blindar_catalogo_truncate BEFORE TRUNCATE ON plataforma.%I
                    FOR EACH STATEMENT EXECUTE FUNCTION plataforma._blindar_catalogo()', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['configuracion', 'app_access'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS auditar_fuera_de_la_api ON plataforma.%I', t);
    EXECUTE format('CREATE TRIGGER auditar_fuera_de_la_api AFTER INSERT OR UPDATE OR DELETE ON plataforma.%I
                    FOR EACH ROW EXECUTE FUNCTION plataforma._auditar_fuera_de_la_api()', t);
    EXECUTE format('DROP TRIGGER IF EXISTS auditar_fuera_de_la_api_truncate ON plataforma.%I', t);
    EXECUTE format('CREATE TRIGGER auditar_fuera_de_la_api_truncate BEFORE TRUNCATE ON plataforma.%I
                    FOR EACH STATEMENT EXECUTE FUNCTION plataforma._auditar_fuera_de_la_api()', t);
  END LOOP;
END $$;

-- Post-check: las 6 tablas tienen su disparador (⊥ se da por blindado a ciegas).
DO $$
DECLARE v TEXT;
BEGIN
  SELECT string_agg(t, ', ') INTO v FROM unnest(ARRAY['permisos', 'rol_permisos', 'roles_cuenta', 'apps', 'configuracion', 'app_access']) t
  WHERE NOT EXISTS (SELECT 1 FROM pg_trigger g JOIN pg_class c ON c.oid = g.tgrelid JOIN pg_namespace n ON n.oid = c.relnamespace
                    WHERE n.nspname = 'plataforma' AND c.relname = t AND NOT g.tgisinternal
                      AND g.tgname IN ('blindar_catalogo', 'auditar_fuera_de_la_api'));
  IF v IS NOT NULL THEN RAISE EXCEPTION 'quedaron sin blindaje: %', v; END IF;
END $$;
