-- supabase/migrations-draft/antojo_reemplazo_atomico.sql
-- ============================================================
-- antojo: corregir lo comido en una sola transacción, y dos arreglos chicos.
--
--   1. `reemplazar_registro`: antes eran dos pedidos (cargar el nuevo y borrar el viejo). Si se cortaba en el medio, o si
--      el viejo ya no estaba, la comida quedaba dos veces.
--   2. `guardar_comida`: una porción que ya no existe daba 23503 en cada reintento. Ahora queda sin porción, con sus
--      gramos, igual que cuando la porción se borra después.
--   3. `alimentos.sinonimos`: era el único texto libre sin tope de largo.
--
-- REQUIERE: antojo_esquema.
-- ============================================================

CREATE OR REPLACE FUNCTION antojo.reemplazar_registro(p_viejos UUID[], p JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_id UUID := (p ->> 'id')::uuid;
  v_borrados INTEGER;
  v_dia DATE;
  v_nuevo JSONB;
BEGIN
  PERFORM antojo.exigir_escritura();
  IF v_id IS NULL THEN
    RAISE EXCEPTION 'falta_id' USING ERRCODE = '22023';
  END IF;
  -- Un ítem guardado no se edita: el reemplazo lleva siempre otro id.
  IF v_id = ANY (p_viejos) THEN
    RAISE EXCEPTION 'id_en_uso' USING ERRCODE = '22023';
  END IF;

  -- Primero se borra: si otro pedido está reemplazando el mismo, este espera acá y después ya no lo encuentra.
  DELETE FROM antojo.registros r WHERE r.id = ANY (p_viejos) AND r.dueno = (SELECT auth.uid());
  GET DIAGNOSTICS v_borrados = ROW_COUNT;

  IF v_borrados = 0 THEN
    -- O es un reintento de algo que sí se guardó, o el registro se borró o se corrigió desde otro lado.
    SELECT r.dia INTO v_dia FROM antojo.registros r WHERE r.id = v_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'no_existe' USING ERRCODE = '22023';
    END IF;
    RETURN jsonb_build_object('id', v_id, 'dia', v_dia, 'repetido', true);
  END IF;

  v_nuevo := antojo.registrar_comida(p);
  -- Ese id ya era de otra comida: se deshace todo en vez de borrar la vieja sin cargar nada.
  IF (v_nuevo ->> 'repetido')::boolean THEN
    RAISE EXCEPTION 'id_en_uso' USING ERRCODE = '22023';
  END IF;
  RETURN v_nuevo;
END $$;
COMMENT ON FUNCTION antojo.reemplazar_registro(UUID[], JSONB) IS
  'Cambia un registro por otro en una transacción. p_viejos: el original y los de intentos sin respuesta. Formato de p: el de registrar_comida.';
REVOKE ALL ON FUNCTION antojo.reemplazar_registro(UUID[], JSONB) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION antojo.reemplazar_registro(UUID[], JSONB) TO authenticated;

-- Igual a la de antojo_esquema, salvo el LEFT JOIN con porciones.
CREATE OR REPLACE FUNCTION antojo.guardar_comida(p JSONB)
RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_id UUID := coalesce((p ->> 'id')::uuid, gen_random_uuid());
  v_ingredientes JSONB := p -> 'ingredientes';
  v_n INTEGER;
BEGIN
  PERFORM antojo.exigir_escritura();
  IF jsonb_typeof(v_ingredientes) IS DISTINCT FROM 'array' OR jsonb_array_length(v_ingredientes) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'ingredientes_invalidos' USING ERRCODE = '22023';
  END IF;

  INSERT INTO antojo.comidas (id, nombre, momento, favorita)
  VALUES (v_id, p ->> 'nombre', p ->> 'momento', coalesce((p ->> 'favorita')::boolean, false))
  ON CONFLICT (id) DO NOTHING;
  IF NOT FOUND THEN
    UPDATE antojo.comidas c
    SET nombre = p ->> 'nombre', momento = p ->> 'momento', favorita = coalesce((p ->> 'favorita')::boolean, c.favorita)
    WHERE c.id = v_id AND c.dueno = (SELECT auth.uid());
    IF NOT FOUND THEN
      RAISE EXCEPTION 'id_en_uso' USING ERRCODE = '22023';
    END IF;
    DELETE FROM antojo.ingredientes i WHERE i.comida_id = v_id;
  END IF;

  INSERT INTO antojo.ingredientes (comida_id, alimento_id, porcion_id, cantidad, gramos, orden)
  SELECT v_id, a.id, o.id, coalesce((e.v ->> 'cantidad')::numeric, 1), (e.v ->> 'gramos')::numeric, e.n - 1
  FROM jsonb_array_elements(v_ingredientes) WITH ORDINALITY e(v, n)
  JOIN antojo.alimentos a ON a.id = (e.v ->> 'alimento_id')::uuid AND (a.dueno IS NULL OR a.dueno = (SELECT auth.uid()))
  LEFT JOIN antojo.porciones o ON o.id = (e.v ->> 'porcion_id')::uuid AND o.alimento_id = a.id;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  IF v_n <> jsonb_array_length(v_ingredientes) THEN
    RAISE EXCEPTION 'alimento_no_disponible' USING ERRCODE = '22023';
  END IF;
  RETURN v_id;
END $$;

ALTER TABLE antojo.alimentos DROP CONSTRAINT IF EXISTS alimentos_sinonimos_largo;
ALTER TABLE antojo.alimentos ADD CONSTRAINT alimentos_sinonimos_largo
  CHECK (length(array_to_string(sinonimos, '')) <= 2000);

NOTIFY pgrst, 'reload schema';
