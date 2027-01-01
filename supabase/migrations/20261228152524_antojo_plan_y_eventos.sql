-- supabase/migrations-draft/antojo_plan_y_eventos.sql
-- ============================================================
-- antojo: lo que se piensa comer y los eventos (etapa 2).
--
--   1. `plan`: una comida pensada para un día y un momento. O apunta a una comida habitual, o es un nombre a ojo.
--   2. `eventos`: una cita, una reunión o un entrenamiento, con criterios propios y un «¿cómo salió?» opcional.
--   3. `registros.plan_id`: qué comida planeada se comió. «Comido» se deduce de que ese registro exista; en el plan solo se
--      guarda «salteada». Un índice único impide confirmar dos veces la misma desde dos dispositivos.
--   4. `registrar_comida`, `reemplazar_registro` y `borrar_mis_datos` tienen en cuenta lo nuevo.
--
-- REQUIERE: antojo_esquema y antojo_reemplazo_atomico.
-- ============================================================

CREATE TABLE IF NOT EXISTS antojo.eventos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dueno UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  dia DATE NOT NULL CHECK (isfinite(dia)),
  hora TIME,
  tipo TEXT NOT NULL CHECK (tipo IN ('cita', 'intimo', 'reunion', 'entrenamiento', 'exigente', 'otro')),
  nombre TEXT CHECK (length(trim(nombre)) BETWEEN 1 AND 120),
  criterios TEXT[] NOT NULL DEFAULT '{}' CHECK (
    cardinality(criterios) <= 12 AND array_position(criterios, NULL) IS NULL AND length(array_to_string(criterios, '')) <= 1000
  ),
  salio SMALLINT CHECK (salio BETWEEN 1 AND 5),
  energia SMALLINT CHECK (energia BETWEEN 1 AND 5),
  digestion SMALLINT CHECK (digestion BETWEEN 1 AND 5),
  deseo SMALLINT CHECK (deseo BETWEEN 1 AND 5),
  encuentro SMALLINT CHECK (encuentro BETWEEN 1 AND 5),
  comentario TEXT CHECK (length(comentario) <= 2000),
  sin_respuesta BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT eventos_encuentro_segun_tipo CHECK (encuentro IS NULL OR tipo IN ('cita', 'intimo'))
);
COMMENT ON TABLE antojo.eventos IS 'Comida con propósito: qué hay ese día, con qué criterios y cómo salió. Datos íntimos sin cifrar.';
COMMENT ON COLUMN antojo.eventos.dia IS 'Día lógico, con corte a las 04:00. Una hora anterior a las 04:00 es de la madrugada siguiente.';
COMMENT ON COLUMN antojo.eventos.sin_respuesta IS 'La persona eligió no contestar «¿cómo salió?». No se vuelve a preguntar.';
CREATE INDEX IF NOT EXISTS eventos_dueno_dia_idx ON antojo.eventos (dueno, dia);

CREATE TABLE IF NOT EXISTS antojo.plan (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dueno UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  dia DATE NOT NULL CHECK (isfinite(dia)),
  momento TEXT NOT NULL CHECK (momento IN ('desayuno', 'almuerzo', 'merienda', 'cena', 'colacion')),
  nombre TEXT NOT NULL CHECK (length(trim(nombre)) BETWEEN 1 AND 120),
  comida_id UUID REFERENCES antojo.comidas(id) ON DELETE SET NULL,
  tamano TEXT CHECK (tamano IN ('chica', 'normal', 'grande')),
  kcal NUMERIC CHECK (kcal BETWEEN 0 AND 1000000),
  evento_id UUID REFERENCES antojo.eventos(id) ON DELETE SET NULL,
  salteada BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT plan_a_ojo_o_habitual CHECK (comida_id IS NULL OR (tamano IS NULL AND kcal IS NULL))
);
COMMENT ON TABLE antojo.plan IS 'Lo que se piensa comer. Con comida_id es una habitual; sin él, un nombre a ojo con tamaño y calorías opcionales.';
COMMENT ON COLUMN antojo.plan.salteada IS 'Solo esto se guarda acá. «Comida» se deduce de registros.plan_id.';
CREATE INDEX IF NOT EXISTS plan_dueno_dia_idx ON antojo.plan (dueno, dia);
CREATE INDEX IF NOT EXISTS plan_comida_idx ON antojo.plan (comida_id);
CREATE INDEX IF NOT EXISTS plan_evento_idx ON antojo.plan (evento_id);

ALTER TABLE antojo.registros ADD COLUMN IF NOT EXISTS plan_id UUID REFERENCES antojo.plan(id) ON DELETE SET NULL;
COMMENT ON COLUMN antojo.registros.plan_id IS 'La comida planeada que se resolvió con este registro, haya sido esa u otra cosa.';
CREATE UNIQUE INDEX IF NOT EXISTS registros_plan_unico ON antojo.registros (plan_id) WHERE plan_id IS NOT NULL;

ALTER TABLE antojo.eventos ENABLE ROW LEVEL SECURITY;
ALTER TABLE antojo.plan ENABLE ROW LEVEL SECURITY;

-- Mismas reglas que en antojo_esquema. `registros` se repite para sumar que el plan también sea propio.
DO $$
DECLARE
  c_puede CONSTANT TEXT := '(SELECT plataforma.has_app_access(''antojo'')) AND (SELECT antojo.mfa_cumplido())';
  c_consintio CONSTANT TEXT := '(SELECT antojo.consintio())';
  c_propio CONSTANT TEXT := 'dueno = (SELECT auth.uid())';
  c_comida CONSTANT TEXT :=
    '(comida_id IS NULL OR EXISTS (SELECT 1 FROM antojo.comidas c WHERE c.id = comida_id AND c.dueno = (SELECT auth.uid())))';
  c_evento CONSTANT TEXT :=
    '(evento_id IS NULL OR EXISTS (SELECT 1 FROM antojo.eventos e WHERE e.id = evento_id AND e.dueno = (SELECT auth.uid())))';
  c_plan CONSTANT TEXT :=
    '(plan_id IS NULL OR EXISTS (SELECT 1 FROM antojo.plan pl WHERE pl.id = plan_id AND pl.dueno = (SELECT auth.uid())))';
  f RECORD;
  v_accion TEXT;
  v_nombre TEXT;
  v_clausulas TEXT;
BEGIN
  FOR f IN SELECT * FROM (VALUES
    ('eventos',   NULL),
    ('plan',      c_comida || ' AND ' || c_evento),
    ('registros', c_comida || ' AND ' || c_plan)
  ) v(tabla, extra)
  LOOP
    EXECUTE format('REVOKE ALL ON antojo.%I FROM PUBLIC, anon, authenticated, service_role', f.tabla);
    FOREACH v_accion IN ARRAY '{select,insert,update,delete}'::text[] LOOP
      v_nombre := f.tabla || '_' || v_accion;
      v_clausulas := '';
      IF v_accion <> 'insert' THEN
        v_clausulas := format(' USING (%s AND %s)', c_propio, c_puede);
      END IF;
      IF v_accion IN ('insert', 'update') THEN
        v_clausulas := v_clausulas || format(' WITH CHECK (%s)', concat_ws(' AND ', c_propio, f.extra, c_puede, c_consintio));
      END IF;
      EXECUTE format('DROP POLICY IF EXISTS %I ON antojo.%I', v_nombre, f.tabla);
      EXECUTE format('CREATE POLICY %I ON antojo.%I FOR %s TO authenticated%s', v_nombre, f.tabla, v_accion, v_clausulas);
      EXECUTE format('GRANT %s ON antojo.%I TO authenticated', v_accion, f.tabla);
    END LOOP;
    EXECUTE format('DROP TRIGGER IF EXISTS al_actualizar ON antojo.%I', f.tabla);
    EXECUTE format('CREATE TRIGGER al_actualizar BEFORE UPDATE ON antojo.%I FOR EACH ROW EXECUTE FUNCTION antojo.al_actualizar()', f.tabla);
  END LOOP;
END $$;

-- Igual a la de antojo_esquema, más `plan_id`.
CREATE OR REPLACE FUNCTION antojo.registrar_comida(p JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_id UUID := (p ->> 'id')::uuid;
  v_plan UUID := (p ->> 'plan_id')::uuid;
  v_tipo TEXT := p ->> 'tipo';
  v_items JSONB := p -> 'items';
  v_previo UUID;
  v_dia DATE;
  v_n INTEGER;
BEGIN
  PERFORM antojo.exigir_escritura();
  IF v_id IS NULL THEN
    RAISE EXCEPTION 'falta_id' USING ERRCODE = '22023';
  END IF;

  IF v_plan IS NOT NULL THEN
    -- Traba la planeada: si dos dispositivos la confirman a la vez, el segundo espera y encuentra el registro del primero.
    PERFORM 1 FROM antojo.plan pl WHERE pl.id = v_plan FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'plan_no_disponible' USING ERRCODE = '22023';
    END IF;
    SELECT r.id, r.dia INTO v_previo, v_dia FROM antojo.registros r WHERE r.plan_id = v_plan;
    IF FOUND THEN
      RETURN jsonb_build_object('id', v_previo, 'dia', v_dia, 'repetido', true);
    END IF;
  END IF;

  INSERT INTO antojo.registros (id, comido_en, zona, momento, nombre, tipo, tamano, comida_id, plan_id)
  VALUES (v_id, (p ->> 'comido_en')::timestamptz, p ->> 'zona', p ->> 'momento', p ->> 'nombre', v_tipo,
    p ->> 'tamano', (p ->> 'comida_id')::uuid, v_plan)
  ON CONFLICT (id) DO NOTHING
  RETURNING dia INTO v_dia;

  IF NOT FOUND THEN
    -- Reintento: vale lo que se guardó la primera vez. Si el id es de otra persona, RLS no deja verlo.
    SELECT r.dia INTO v_dia FROM antojo.registros r WHERE r.id = v_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'id_en_uso' USING ERRCODE = '22023';
    END IF;
    RETURN jsonb_build_object('id', v_id, 'dia', v_dia, 'repetido', true);
  END IF;

  IF v_tipo = 'estimacion' THEN
    INSERT INTO antojo.registro_items (registro_id, nombre, kcal)
    VALUES (v_id, p ->> 'nombre', (p ->> 'kcal')::numeric);
  ELSE
    IF jsonb_typeof(v_items) IS DISTINCT FROM 'array' OR jsonb_array_length(v_items) NOT BETWEEN 1 AND 100 THEN
      RAISE EXCEPTION 'items_invalidos' USING ERRCODE = '22023';
    END IF;

    INSERT INTO antojo.registro_items (registro_id, alimento_id, nombre, cantidad, porcion_nombre, gramos,
      kcal, proteinas_g, carbohidratos_g, grasas_g, fibra_g, sodio_mg, calcio_mg, hierro_mg, orden)
    SELECT v_id, a.id, a.nombre, coalesce(i.cantidad, 1), i.porcion_nombre, i.gramos,
      round(a.kcal * i.gramos / 100, 4), round(a.proteinas_g * i.gramos / 100, 4),
      round(a.carbohidratos_g * i.gramos / 100, 4), round(a.grasas_g * i.gramos / 100, 4),
      round(a.fibra_g * i.gramos / 100, 4), round(a.sodio_mg * i.gramos / 100, 4),
      round(a.calcio_mg * i.gramos / 100, 4), round(a.hierro_mg * i.gramos / 100, 4), i.n - 1
    FROM (
      SELECT e.n, (e.v ->> 'alimento_id')::uuid AS alimento_id, (e.v ->> 'gramos')::numeric AS gramos,
        (e.v ->> 'cantidad')::numeric AS cantidad, e.v ->> 'porcion_nombre' AS porcion_nombre
      FROM jsonb_array_elements(v_items) WITH ORDINALITY e(v, n)
    ) i
    JOIN antojo.alimentos a ON a.id = i.alimento_id AND (a.dueno IS NULL OR a.dueno = (SELECT auth.uid()));
    GET DIAGNOSTICS v_n = ROW_COUNT;
    IF v_n <> jsonb_array_length(v_items) THEN
      RAISE EXCEPTION 'alimento_no_disponible' USING ERRCODE = '22023';
    END IF;
  END IF;

  -- Si la había marcado como salteada y al final comió, manda lo comido.
  UPDATE antojo.plan pl SET salteada = false WHERE pl.id = v_plan AND pl.salteada;

  RETURN jsonb_build_object('id', v_id, 'dia', v_dia, 'repetido', false);
END $$;

-- Igual a la de antojo_reemplazo_atomico, salvo que el registro nuevo hereda la comida planeada del viejo.
CREATE OR REPLACE FUNCTION antojo.reemplazar_registro(p_viejos UUID[], p JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_id UUID := (p ->> 'id')::uuid;
  v_plan UUID;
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

  SELECT r.plan_id INTO v_plan FROM antojo.registros r
  WHERE r.id = ANY (p_viejos) AND r.dueno = (SELECT auth.uid()) AND r.plan_id IS NOT NULL
  LIMIT 1;

  -- Primero se borra: si otro pedido está reemplazando el mismo, este espera acá y después ya no lo encuentra.
  DELETE FROM antojo.registros r WHERE r.id = ANY (p_viejos) AND r.dueno = (SELECT auth.uid());
  IF NOT FOUND THEN
    -- O es un reintento de algo que sí se guardó, o el registro se borró o se corrigió desde otro lado.
    SELECT r.dia INTO v_dia FROM antojo.registros r WHERE r.id = v_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'no_existe' USING ERRCODE = '22023';
    END IF;
    RETURN jsonb_build_object('id', v_id, 'dia', v_dia, 'repetido', true);
  END IF;

  v_nuevo := antojo.registrar_comida(p || jsonb_build_object('plan_id', v_plan));
  -- Ese id ya era de otra comida: se deshace todo en vez de borrar la vieja sin cargar nada.
  IF (v_nuevo ->> 'repetido')::boolean THEN
    RAISE EXCEPTION 'id_en_uso' USING ERRCODE = '22023';
  END IF;
  RETURN v_nuevo;
END $$;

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
  WHERE schemaname = 'antojo' AND tablename IN ('plan', 'eventos', 'registros') AND (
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
END $$;

NOTIFY pgrst, 'reload schema';
