-- ============================================================
-- «Confiar en este dispositivo 7 días» (tarea #348 de GuarNote).
--
-- ## El problema
--
-- Un login con contraseña nace SIEMPRE en `aal1`: GoTrue ⊥ emite `aal2` sin verificar un TOTP en esa
-- sesión, y el servidor de `cuenta` ⊥ tiene ninguna clave que lo salte (⊥ service_role). ∴ «recordar
-- el dispositivo» ⊥ puede ser «emitir aal2 al entrar»: tiene que ser CONSERVAR la sesión aal2 que ya
-- pasó el código.
--
-- ## Cómo
--
-- - Al verificar el código con la casilla marcada, la sesión queda REGISTRADA acá.
-- - Al «salir» una sesión registrada, `cuenta` ⊥ la revoca: su pase de renovación pasa a una cookie
--   HttpOnly (`guarnold_confianza`). El próximo login con contraseña, en ese navegador, retoma esa
--   sesión (ya aal2) en vez de la aal1 recién creada. Lo hace el servidor, ⊥ la base.
-- - Las apps ⊥ cambian: siguen mirando `aal = 'aal2'`. Y como el `amr` conserva la hora del código
--   ORIGINAL, lo sensible (`verificacion_reciente` ≤ 5 min: tokens del MCP, admin, cambiar clave)
--   sigue pidiendo un código fresco.
--
-- ## Vencimiento (fijo, ⊥ se renueva con el uso)
--
-- Lo da la sesión: `limpiar_sesiones_vencidas` borra toda sesión de más de 7 días. La limpieza por
-- inactividad (48 h) exceptúa a las registradas — sin eso, volver el lunes tras un fin de semana
-- encontraría la sesión ya borrada. El tope de 7 días NO se exceptúa.
--
-- ## Qué guarda (y qué ⊥)
--
-- Solo QUÉ sesión es de confianza. ⊥ hay secreto propio ni hash: el pase vive en la cookie y su
-- validez la decide GoTrue (si la sesión se borró, el pase ⊥ renueva). Acceso SOLO por las funciones
-- de abajo, cada una acotada al usuario del JWT.
--
-- ## Revocación
--
-- Borrar la fila de `auth.sessions` borra en cascada la fila de acá (FK) — «salir de todos lados»,
-- cuenta bloqueada y vencimiento ya lo hacen. Cambiar la contraseña o el factor TOTP llama a
-- `dejar_de_confiar_todos()` desde el servidor.
-- ============================================================

CREATE TABLE IF NOT EXISTS plataforma.dispositivos_confiables (
  session_id UUID PRIMARY KEY REFERENCES auth.sessions (id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  navegador TEXT NOT NULL DEFAULT '' CHECK (length(navegador) <= 200),
  creado TIMESTAMPTZ NOT NULL DEFAULT now()
);
COMMENT ON TABLE plataforma.dispositivos_confiables IS
  'Sesiones aal2 que el usuario marcó «confiar en este dispositivo» (#348). Solo se toca por las funciones registrar_/dejar_de_confiar*; ⊥ guarda secretos.';
CREATE INDEX IF NOT EXISTS dispositivos_confiables_user_idx
  ON plataforma.dispositivos_confiables (user_id);
ALTER TABLE plataforma.dispositivos_confiables ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE plataforma.dispositivos_confiables FROM PUBLIC, anon, authenticated;

-- ── Registrar: solo una sesión que ACABA de pasar el código ──────────────────
CREATE OR REPLACE FUNCTION plataforma.registrar_dispositivo_confiable(p_navegador TEXT DEFAULT '')
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_sesion UUID := nullif((SELECT auth.jwt()) ->> 'session_id', '')::UUID;
BEGIN
  IF v_uid IS NULL OR v_sesion IS NULL THEN
    RAISE EXCEPTION 'Sin sesión.' USING ERRCODE = '42501';
  END IF;
  IF coalesce((SELECT auth.jwt()) ->> 'aal', '') <> 'aal2' THEN
    RAISE EXCEPTION 'Para confiar en este dispositivo primero ingresá el código de verificación.'
      USING ERRCODE = '42501', HINT = 'cuenta';
  END IF;
  -- Código de los últimos 5 min: un pase aal2 viejo o robado ⊥ puede marcarse «de confianza».
  IF NOT EXISTS (
    SELECT 1
    FROM jsonb_array_elements(coalesce((SELECT auth.jwt()) -> 'amr', '[]'::JSONB)) AS e
    WHERE e ->> 'method' = 'totp'
      AND (e ->> 'timestamp')::BIGINT >= extract(epoch FROM now())::BIGINT - 300
  ) THEN
    RAISE EXCEPTION 'Para esto ingresá un código de verificación nuevo.'
      USING ERRCODE = '42501', HINT = 'cuenta', DETAIL = 'reverificar';
  END IF;

  INSERT INTO plataforma.dispositivos_confiables (session_id, user_id, navegador)
  SELECT s.id, s.user_id, left(coalesce(p_navegador, ''), 200)
  FROM auth.sessions s
  WHERE s.id = v_sesion AND s.user_id = v_uid
  ON CONFLICT (session_id) DO UPDATE SET navegador = EXCLUDED.navegador;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'La sesión ⊥ existe.' USING ERRCODE = '42501';
  END IF;
END;
$$;

-- ── ¿Esta sesión es de confianza? (la consulta `cuenta` antes de «salir» y al retomarla) ──
CREATE OR REPLACE FUNCTION plataforma.es_dispositivo_confiable()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT coalesce((SELECT auth.jwt()) ->> 'aal', '') = 'aal2'
     AND EXISTS (
       SELECT 1
       FROM plataforma.dispositivos_confiables d
       WHERE d.user_id = (SELECT auth.uid())
         AND d.session_id = nullif((SELECT auth.jwt()) ->> 'session_id', '')::UUID
     );
$$;

-- ── Mi cuenta: la lista ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION plataforma.mis_dispositivos_confiables()
RETURNS TABLE (
  session_id UUID,
  navegador TEXT,
  creado TIMESTAMPTZ,
  ultimo_uso TIMESTAMPTZ,
  vence TIMESTAMPTZ,
  actual BOOLEAN
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT d.session_id,
         d.navegador,
         d.creado,
         coalesce(s.refreshed_at AT TIME ZONE 'UTC', s.updated_at, s.created_at),
         -- El mismo tope de 7 días de `limpiar_sesiones_vencidas`.
         s.created_at + INTERVAL '7 days',
         d.session_id = nullif((SELECT auth.jwt()) ->> 'session_id', '')::UUID
  FROM plataforma.dispositivos_confiables d
  JOIN auth.sessions s ON s.id = d.session_id
  WHERE d.user_id = (SELECT auth.uid())
  ORDER BY d.creado DESC;
$$;

-- ── Dejar de confiar en UNO ─────────────────────────────────────────────────
-- Si es otro dispositivo, además se borra su sesión (se revoca de verdad). Si es el actual, solo se
-- le quita la confianza: seguís adentro, y al salir la sesión se revoca como cualquiera.
CREATE OR REPLACE FUNCTION plataforma.dejar_de_confiar(p_sesion UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_actual UUID := nullif((SELECT auth.jwt()) ->> 'session_id', '')::UUID;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sin sesión.' USING ERRCODE = '42501';
  END IF;
  DELETE FROM plataforma.dispositivos_confiables
  WHERE session_id = p_sesion AND user_id = v_uid;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ese dispositivo ya ⊥ está en la lista.' USING ERRCODE = '22023', HINT = 'cuenta';
  END IF;
  IF p_sesion IS DISTINCT FROM v_actual THEN
    DELETE FROM auth.sessions WHERE id = p_sesion AND user_id = v_uid;
  END IF;
END;
$$;

-- ── Dejar de confiar en TODOS (cambio de contraseña o de factor TOTP) ───────
-- Devuelve cuántos. La sesión actual conserva su sesión pero pierde la confianza.
CREATE OR REPLACE FUNCTION plataforma.dejar_de_confiar_todos()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_actual UUID := nullif((SELECT auth.jwt()) ->> 'session_id', '')::UUID;
  v_ids UUID[];
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sin sesión.' USING ERRCODE = '42501';
  END IF;
  WITH borradas AS (
    DELETE FROM plataforma.dispositivos_confiables
    WHERE user_id = v_uid
    RETURNING session_id
  )
  SELECT coalesce(array_agg(session_id), '{}') INTO v_ids FROM borradas;
  DELETE FROM auth.sessions
  WHERE user_id = v_uid
    AND id = ANY (v_ids)
    AND id IS DISTINCT FROM v_actual;
  RETURN coalesce(array_length(v_ids, 1), 0);
END;
$$;

REVOKE ALL ON FUNCTION plataforma.registrar_dispositivo_confiable(TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION plataforma.es_dispositivo_confiable() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION plataforma.mis_dispositivos_confiables() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION plataforma.dejar_de_confiar(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION plataforma.dejar_de_confiar_todos() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION plataforma.registrar_dispositivo_confiable(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION plataforma.es_dispositivo_confiable() TO authenticated;
GRANT EXECUTE ON FUNCTION plataforma.mis_dispositivos_confiables() TO authenticated;
GRANT EXECUTE ON FUNCTION plataforma.dejar_de_confiar(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION plataforma.dejar_de_confiar_todos() TO authenticated;

-- ── La limpieza por inactividad exceptúa a las sesiones de confianza ────────
-- Mismo cuerpo que `20261005213330_plataforma_limite_de_sesion`; cambia SOLO la cláusula de las
-- 48 h. El tope de 7 días vale para todas.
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
     OR (
       coalesce(s.refreshed_at AT TIME ZONE 'UTC', s.updated_at, s.created_at)
         < now() - INTERVAL '48 hours'
       AND NOT EXISTS (
         SELECT 1 FROM plataforma.dispositivos_confiables d WHERE d.session_id = s.id
       )
     );
  GET DIAGNOSTICS borradas = ROW_COUNT;
  RETURN borradas;
END;
$$;

COMMENT ON FUNCTION plataforma.limpiar_sesiones_vencidas() IS
  'Borra (= revoca) las sesiones de más de 7 días o con 48 h sin renovarse; las de «confiar en este dispositivo» (#348) solo caen por el tope de 7 días. La corre pg_cron cada 10 min.';

NOTIFY pgrst, 'reload schema';
