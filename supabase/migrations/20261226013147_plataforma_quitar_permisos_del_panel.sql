-- ============================================================
-- Quitar los permisos que la pantalla «Data API» del panel dio sobre `plataforma` (#2026-0976).
--
-- Por qué: el 2026-11-01 esa pantalla ejecutó en producción `GRANT SELECT, INSERT, UPDATE, DELETE` sobre 8 tablas
-- y `GRANT EXECUTE` sobre 8 funciones, a anon, authenticated y service_role. Las migraciones los habían quitado.
-- `plataforma` está expuesto en la API ∴ alcanzaba con la clave pública, sin sesión, para:
--   · exponer_esquema(): sumar un esquema a la API. Con `net` expuesto, la base haría pedidos HTTP a cualquier URL;
--   · _auditar(): escribir registros falsos en la auditoría, que además no se pueden borrar;
--   · hook_antes_de_crear_usuario(): averiguar si un email tiene una invitación vigente.
-- Las tablas seguían protegidas por RLS (activado, sin policies de escritura), pero service_role saltea RLS.
--
-- Estado objetivo:
--   · anon: ejecuta solo config_publica y has_app_access. Ninguna tabla.
--   · authenticated: las funciones que verifican adentro quién llama; lee apps y app_access (con RLS). Nada interno.
--   · service_role: ejecuta solo has_app_access y lee apps y app_access.
--   · supabase_auth_admin (GoTrue): conserva hook_antes_de_crear_usuario; sin eso no habría altas.
-- Las funciones internas las llaman otras SECURITY DEFINER, disparadores o pg_cron, todos como `postgres`: no
-- necesitan estos permisos. Nadie más las usa (revisados guarnote, pivot, portfolio, monitor y este servidor).
--
-- 🔴 No dar permisos desde la pantalla «Data API» del panel: pisa lo que dicen las migraciones.
-- ============================================================

-- ── Tablas ───────────────────────────────────────────────────────────────────

REVOKE ALL ON ALL TABLES IN SCHEMA plataforma FROM PUBLIC, anon;

REVOKE ALL ON
  plataforma.administradores,
  plataforma.auditoria,
  plataforma.codigos_canjeados,
  plataforma.configuracion,
  plataforma.invitaciones,
  plataforma.permisos,
  plataforma.rol_permisos,
  plataforma.roles_cuenta
FROM authenticated, service_role;

-- ── Funciones internas ───────────────────────────────────────────────────────

-- `tiene_permiso` no la tocó el panel: 20261008170000 se la dio a authenticated y producción ya no lo tiene. Solo la
-- usa _exigir_permiso ∴ se deja cerrada en todos lados.
REVOKE ALL ON FUNCTION
  plataforma._auditar(TEXT, UUID, JSONB),
  plataforma._exigir_cuenta_gestionable(UUID),
  plataforma._exigir_permiso(TEXT, BOOLEAN),
  plataforma._validar_rol_asignable(),
  plataforma.exponer_esquema(TEXT),
  plataforma.hook_antes_de_crear_usuario(JSONB),
  plataforma.limpiar_sesiones_vencidas(),
  plataforma.tiene_permiso(TEXT)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION plataforma.hook_antes_de_crear_usuario(JSONB) TO supabase_auth_admin;

-- Unirse a una app exige sesión.
REVOKE ALL ON FUNCTION plataforma.unirme(TEXT) FROM PUBLIC, anon, service_role;

-- ── Control: si algo quedó abierto, la migración falla y no se aplica nada ───

DO $$
DECLARE v_sobra TEXT;
BEGIN
  SELECT string_agg(r.rol || ' ejecuta ' || p.proname, ', ' ORDER BY r.rol, p.proname) INTO v_sobra
  FROM pg_proc p
  CROSS JOIN (VALUES ('anon'), ('authenticated'), ('service_role')) r(rol)
  WHERE p.pronamespace = 'plataforma'::regnamespace
    AND has_function_privilege(r.rol, p.oid, 'EXECUTE')
    AND CASE r.rol
      WHEN 'anon' THEN p.proname NOT IN ('config_publica', 'has_app_access')
      WHEN 'service_role' THEN p.proname <> 'has_app_access'
      ELSE p.proname LIKE '\_%' OR p.proname IN
        ('exponer_esquema', 'hook_antes_de_crear_usuario', 'limpiar_sesiones_vencidas', 'tiene_permiso')
    END;
  IF v_sobra IS NOT NULL THEN
    RAISE EXCEPTION 'plataforma: quedaron permisos de más sobre funciones: %', v_sobra;
  END IF;

  SELECT string_agg(r.rol || ' ' || v.priv || ' ' || c.relname, ', ' ORDER BY r.rol, c.relname, v.priv) INTO v_sobra
  FROM pg_class c
  CROSS JOIN (VALUES ('anon'), ('authenticated'), ('service_role')) r(rol)
  CROSS JOIN (VALUES ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE')) v(priv)
  WHERE c.relnamespace = 'plataforma'::regnamespace AND c.relkind IN ('r', 'p', 'v', 'm')
    AND has_table_privilege(r.rol, c.oid, v.priv)
    AND NOT (r.rol <> 'anon' AND v.priv = 'SELECT' AND c.relname IN ('app_access', 'apps'));
  IF v_sobra IS NOT NULL THEN
    RAISE EXCEPTION 'plataforma: quedaron permisos de más sobre tablas: %', v_sobra;
  END IF;

  IF NOT has_function_privilege('supabase_auth_admin', 'plataforma.hook_antes_de_crear_usuario(jsonb)', 'EXECUTE') THEN
    RAISE EXCEPTION 'plataforma: GoTrue perdió hook_antes_de_crear_usuario (nadie podría registrarse)';
  END IF;
END $$;
