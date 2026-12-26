-- supabase/migrations-draft/plataforma_limite_de_sesion.sql
-- ============================================================
-- Vida máxima de sesión (7 días) y cierre por inactividad (48 h) — en el plan FREE.
--
-- Supabase ofrece `sessions_timebox` / `sessions_inactivity_timeout` solo en el plan pago
-- (medido 2026-10-05: la org está en `free`). Esto hace lo mismo desde la base: una tarea de
-- pg_cron que BORRA las sesiones vencidas. Borrar una fila de `auth.sessions` borra en cascada
-- sus refresh tokens (FK `ON DELETE CASCADE`, verificado) — es exactamente lo que hace `signOut`.
--
-- ## Por qué importa
--
-- Un refresh token robado renueva la sesión indefinidamente mientras el dueño ⊥ abra la app (si la
-- abre, la detección de reúso de Supabase anula la sesión). Esto le pone techo: a los 7 días, o a
-- las 48 h sin uso, la sesión deja de existir y el refresh token robado ⊥ renueva nada.
-- Peor caso tras el límite: ≤ 10 min (cada cuánto corre) + ≤ 10 min (vida del JWT ya emitido).
--
-- ## Dónde vive
--
-- Es del PROYECTO (auth.users es uno para las 3 apps) ∴ va en `plataforma`, que hoy vive en este
-- repo (guarnold-hub/docs/acceso-por-app.md §Where). Cuando exista el repo `cuenta`, se muda.
--
-- ## Decisiones
--
-- - Inactividad = desde la última renovación (`refreshed_at`, se actualiza cada ≤10 min mientras la
--   app está abierta) o, si nunca renovó, desde que se creó.
-- - `refreshed_at` es `timestamp` SIN zona en auth (así lo define GoTrue, en UTC) → se convierte.
-- - Los límites viven en la función, ⊥ en una tabla: cambiarlos es una migración revisada, ⊥ un
--   UPDATE que nadie ve.
-- - Los tokens del MCP (PAT) ⊥ son sesiones de auth: se rigen por su propio `expires_at`.
-- ============================================================

CREATE EXTENSION IF NOT EXISTS pg_cron;

CREATE OR REPLACE FUNCTION plataforma.limpiar_sesiones_vencidas()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  borradas INTEGER;
BEGIN
  DELETE FROM auth.sessions s
  WHERE s.created_at < now() - INTERVAL '7 days'
     OR coalesce(s.refreshed_at AT TIME ZONE 'UTC', s.updated_at, s.created_at)
        < now() - INTERVAL '48 hours';
  GET DIAGNOSTICS borradas = ROW_COUNT;
  RETURN borradas;
END;
$$;

COMMENT ON FUNCTION plataforma.limpiar_sesiones_vencidas() IS
  'Borra (= revoca) las sesiones de más de 7 días o con 48 h sin renovarse. La corre pg_cron cada 10 min. Equivalente free de sessions_timebox / inactivity_timeout.';

-- Solo la corre pg_cron (como postgres). Nadie más.
REVOKE ALL ON FUNCTION plataforma.limpiar_sesiones_vencidas() FROM PUBLIC, anon, authenticated;

-- Idempotente: con el mismo nombre, `cron.schedule` actualiza el job en vez de duplicarlo.
SELECT cron.schedule(
  'plataforma-limpiar-sesiones-vencidas',
  '*/10 * * * *',
  $$SELECT plataforma.limpiar_sesiones_vencidas()$$
);
