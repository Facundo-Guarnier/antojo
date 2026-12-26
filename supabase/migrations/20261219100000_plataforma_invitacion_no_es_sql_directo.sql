-- ============================================================
-- Cumplir una invitación ⊥ se audita como «sql_directo_app_access».
--
-- Por qué: cuando el invitado confirma su email, GoTrue (conectado como `supabase_auth_admin`) actualiza
-- auth.users y el disparador `plataforma._cumplir_invitaciones` inserta el acceso en `app_access`. Esa escritura
-- ⊥ viene de la API (`_desde_la_api()` = falso), así que `_auditar_fuera_de_la_api` la registraba como SQL
-- directo y el monitor mandaba una alerta CRÍTICA falsa en CADA invitación aceptada. La acción ya queda auditada
-- por la propia función como `invitacion_cumplida`.
--
-- Excepción con controles (decisión del owner, 2026-12-18): se omite el registro de SQL directo SOLO si se
-- cumplen todas a la vez:
--   · INSERT en app_access, vigente (revoked_at NULL) y con nota 'invitación';
--   · la sesión es la de GoTrue (session_user = supabase_auth_admin; ⊥ cambia con SET ROLE) y la escritura sale
--     de un disparador anidado (pg_trigger_depth() ≥ 2: el de auth.users);
--   · el usuario tiene el email confirmado y existe, para ese email y esa app, una invitación SIN usar, de menos
--     de 30 días y hecha por quien figura como granted_by (la misma condición con la que se cumple).
-- 🔴 Cualquier otra escritura fuera de la API (postgres, migración, service_role, otro rol) sigue auditándose
-- como sql_directo_* → crítica en el monitor. La invitación misma se audita al crearla (`invitacion`).
-- ============================================================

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
  IF plataforma._desde_la_api() THEN
    RETURN coalesce(NEW, OLD);
  END IF;
  -- Invitación cumplida por GoTrue al confirmar el email: la audita `_cumplir_invitaciones` (ver cabecera).
  IF TG_TABLE_NAME = 'app_access' AND TG_OP = 'INSERT'
     AND session_user = 'supabase_auth_admin' AND pg_trigger_depth() >= 2 THEN
    IF NEW.revoked_at IS NULL AND NEW.nota = 'invitación' AND EXISTS (
         SELECT 1 FROM plataforma.invitaciones i JOIN auth.users u ON i.email = lower(u.email)
         WHERE u.id = NEW.user_id AND u.email_confirmed_at IS NOT NULL
           AND i.app = NEW.app AND i.usada IS NULL AND i.creada > now() - INTERVAL '30 days'
           AND i.invitada_por IS NOT DISTINCT FROM NEW.granted_by) THEN
      RETURN NEW;
    END IF;
  END IF;
  PERFORM plataforma._auditar('sql_directo_' || TG_TABLE_NAME,
    CASE WHEN v_fila ? 'user_id' THEN (v_fila ->> 'user_id')::uuid END,
    jsonb_strip_nulls(jsonb_build_object(
      'op', TG_OP,
      'antes', CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END,
      'despues', CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END)));
  RETURN coalesce(NEW, OLD);
END $$;
REVOKE ALL ON FUNCTION plataforma._auditar_fuera_de_la_api() FROM PUBLIC, anon, authenticated;
