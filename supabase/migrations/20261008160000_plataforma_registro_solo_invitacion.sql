-- ============================================================
-- Registro SOLO por invitación: nadie se auto-registra (ni con email+contraseña ni con Google).
--
-- 🔗 guarnold-hub/docs/cuenta-central.md · guarnold-hub/base-proyectos/docs/guides/google-oauth-supabase.md
--
-- ## Por qué un hook y ⊥ «Allow new users to sign up» apagado
--
-- Apagar el registro en el panel corta TODA alta, incluida la de la persona invitada, que hoy se
-- registra sola y recién ahí `plataforma._cumplir_invitaciones()` le da el acceso. Para crear la
-- cuenta por ella haría falta `service_role` en el servidor de `cuenta`, y no la tiene A PROPÓSITO.
-- Y Supabase ⊥ distingue «registro con Google» de «registro con email»: o están los dos o ⊥.
--
-- El hook «Before User Created» de Auth corre ANTES de crear cualquier usuario, sea cual sea el
-- proveedor, y puede rechazarlo. Regla: se crea la cuenta solo si ese email tiene una invitación
-- VIGENTE (la misma condición con la que `_cumplir_invitaciones` la cumple: sin usar y de menos de
-- 30 días). Las cuentas que ya existen ⊥ pasan por acá (el login ⊥ crea usuario).
--
-- ## Activarlo (lo hace el CI, `supabase/despliegue.json → auth`)
--
--   hook_before_user_created_enabled = true
--   hook_before_user_created_uri     = pg-functions://postgres/plataforma/hook_antes_de_crear_usuario
--
-- 🔴 Hasta que esas dos claves se apliquen, la función existe y ⊥ hace nada: el registro sigue
-- abierto. Local: `[auth.hook.before_user_created]` en `supabase/config.toml`.
-- ============================================================

CREATE OR REPLACE FUNCTION plataforma.hook_antes_de_crear_usuario(event JSONB)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_email TEXT := lower(trim(coalesce(event -> 'user' ->> 'email', '')));
BEGIN
  -- Sin email (proveedor que ⊥ lo entrega) ⊥ hay con qué validar la invitación: se rechaza.
  IF v_email <> '' AND EXISTS (
    SELECT 1 FROM plataforma.invitaciones i
    WHERE i.email = v_email
      AND i.usada IS NULL
      AND i.creada > now() - INTERVAL '30 days'
  ) THEN
    RETURN '{}'::JSONB;
  END IF;

  RETURN jsonb_build_object(
    'error', jsonb_build_object(
      'http_code', 403,
      'message', 'El registro es solo por invitación. Pedile a un administrador que te invite.'
    )
  );
END;
$$;

COMMENT ON FUNCTION plataforma.hook_antes_de_crear_usuario(JSONB) IS
  'Hook Before User Created de Auth: deja crear la cuenta solo si el email tiene una invitación vigente (plataforma.invitaciones). Sin invitación → 403. Aplica a todo proveedor.';

-- Solo el servicio de Auth la ejecuta: ⊥ anon, ⊥ authenticated (sería un oráculo de invitaciones).
REVOKE ALL ON FUNCTION plataforma.hook_antes_de_crear_usuario(JSONB) FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA plataforma TO supabase_auth_admin;
GRANT EXECUTE ON FUNCTION plataforma.hook_antes_de_crear_usuario(JSONB) TO supabase_auth_admin;
