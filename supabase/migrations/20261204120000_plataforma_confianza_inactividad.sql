-- ============================================================
-- «Confiar en este dispositivo»: inactividad de 48 h = cierre BÁSICO (tarea #348, ajuste del owner
-- 2026-12-04).
--
-- La regla, en un dispositivo de confianza:
--   - 48 h sin uso → la sesión se cierra «de forma básica»: hay que volver a entrar con la
--     CONTRASEÑA, pero ⊥ con el código.
--   - 7 días desde el código → se cierra del todo: contraseña Y código (lo hace
--     `limpiar_sesiones_vencidas`, sin cambios).
-- Sin la casilla, todo sigue igual: 48 h sin uso o 7 días → contraseña y código.
--
-- ## Cómo
--
-- La sesión de confianza ⊥ se borra a las 48 h (la limpieza la exceptúa desde
-- 20261203180000): si se borrara, al volver habría que pasar el código. En su lugar, cada vez que
-- `cuenta` renueva la sesión pregunta `usar_sesion()`:
--   - 'comun'    → ⊥ es de confianza: sigue como siempre (la limpieza la borra a las 48 h).
--   - 'activa'   → de confianza y usada hace < 48 h: se renueva y se anota el uso.
--   - 'inactiva' → de confianza y SIN uso hace ≥ 48 h: `cuenta` ⊥ la entrega; guarda su pase en
--                  la cookie de confianza y pide la contraseña. Al entrar con ella, `cuenta` llama
--                  `usar_sesion(true)` y el reloj vuelve a cero.
--
-- El reloj es propio (`ultimo_uso`), ⊥ `auth.sessions.refreshed_at`: cuando `cuenta` pregunta, ya
-- renovó (y GoTrue ya movió `refreshed_at` a ahora).
--
-- ## Riesgo conocido (aceptado)
--
-- Quien tenga un pase de ACCESO de esa sesión (≤ 10 min) puede llamar `usar_sesion(true)` y poner
-- el reloj a cero. Solo sirve mientras ese pase vive: pasados los 10 min ⊥ puede renovarlo (el de
-- renovación ⊥ sale del servidor), así que ⊥ alarga nada más allá de eso.
-- ============================================================

ALTER TABLE plataforma.dispositivos_confiables
  ADD COLUMN IF NOT EXISTS ultimo_uso TIMESTAMPTZ NOT NULL DEFAULT now();
COMMENT ON COLUMN plataforma.dispositivos_confiables.ultimo_uso IS
  'Último uso de la sesión según `cuenta` (renovación o ingreso con contraseña). Con ≥ 48 h, la próxima renovación pide la contraseña (⊥ el código).';

CREATE OR REPLACE FUNCTION plataforma.usar_sesion(p_con_clave BOOLEAN DEFAULT false)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_sesion UUID := nullif((SELECT auth.jwt()) ->> 'session_id', '')::UUID;
  v_ultimo TIMESTAMPTZ;
BEGIN
  IF v_uid IS NULL OR v_sesion IS NULL THEN
    RAISE EXCEPTION 'Sin sesión.' USING ERRCODE = '42501';
  END IF;
  IF coalesce((SELECT auth.jwt()) ->> 'aal', '') <> 'aal2' THEN
    RETURN 'comun';
  END IF;
  SELECT d.ultimo_uso INTO v_ultimo
  FROM plataforma.dispositivos_confiables d
  WHERE d.session_id = v_sesion AND d.user_id = v_uid
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN 'comun';
  END IF;
  -- El mismo umbral de inactividad que `limpiar_sesiones_vencidas`.
  IF NOT coalesce(p_con_clave, false) AND v_ultimo < now() - INTERVAL '48 hours' THEN
    RETURN 'inactiva';
  END IF;
  UPDATE plataforma.dispositivos_confiables SET ultimo_uso = now() WHERE session_id = v_sesion;
  RETURN 'activa';
END;
$$;
COMMENT ON FUNCTION plataforma.usar_sesion(BOOLEAN) IS
  '«comun» | «activa» | «inactiva» (de confianza y ≥ 48 h sin uso: pedir la contraseña, ⊥ el código). Anota el uso salvo si está inactiva; con p_con_clave = true (recién entró con la contraseña) lo anota siempre.';
REVOKE ALL ON FUNCTION plataforma.usar_sesion(BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION plataforma.usar_sesion(BOOLEAN) TO authenticated;

-- Reemplazada por `usar_sesion`: ⊥ la usa nadie.
DROP FUNCTION IF EXISTS plataforma.es_dispositivo_confiable();

-- Mi cuenta muestra el último uso propio (el de la regla), ⊥ el de GoTrue.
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
         d.ultimo_uso,
         -- El mismo tope de 7 días de `limpiar_sesiones_vencidas`.
         s.created_at + INTERVAL '7 days',
         d.session_id = nullif((SELECT auth.jwt()) ->> 'session_id', '')::UUID
  FROM plataforma.dispositivos_confiables d
  JOIN auth.sessions s ON s.id = d.session_id
  WHERE d.user_id = (SELECT auth.uid())
  ORDER BY d.creado DESC;
$$;

NOTIFY pgrst, 'reload schema';
