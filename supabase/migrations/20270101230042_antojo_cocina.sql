-- supabase/migrations-draft/antojo_cocina.sql
-- ============================================================
-- antojo: recetas, tandas y lista de compras (etapa 3).
--
--   1. `comidas.rinde` y `comidas.preparacion`: con `rinde`, la comida es una receta y sus ingredientes son los de todas las
--      porciones. Sin él es una habitual: una porción. En los dos casos, una porción = ingredientes / coalesce(rinde, 1).
--   2. `tandas` y `tanda_items`: lo que se cocinó y cuántas porciones dio, con copia de sus nutrientes. Cuántas quedan no se
--      guarda: es porciones - descartadas - lo registrado. Un trigger impide registrar más de las que hay.
--   3. `plan.porciones`, `plan.tanda_id`, `registros.tanda_id` y `registros.tanda_porciones`.
--   4. `alimentos.rubro` y `compra_*`: cómo se compra un alimento del catálogo (crudo, con cáscara). Los valores van aparte.
--   5. `listas` y `lista_items`: una lista por persona. `armar_lista` la arma desde el plan sin perder lo tachado, lo agregado a
--      mano, lo quitado ni las cantidades corregidas.
--
-- REQUIERE: antojo_esquema, antojo_reemplazo_atomico, antojo_plan_y_eventos y antojo_ia.
-- ============================================================

-- ── Recetas ──────────────────────────────────────────────────────────────────

ALTER TABLE antojo.comidas ADD COLUMN IF NOT EXISTS rinde NUMERIC CHECK (rinde > 0 AND rinde <= 100);
ALTER TABLE antojo.comidas ADD COLUMN IF NOT EXISTS preparacion TEXT CHECK (length(preparacion) <= 10000);
COMMENT ON COLUMN antojo.comidas.rinde IS 'Porciones que salen de sus ingredientes. Con valor es una receta; NULL, una habitual de una porción.';

-- ── Tandas ───────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS antojo.tandas (
  id UUID PRIMARY KEY,
  dueno UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  comida_id UUID REFERENCES antojo.comidas(id) ON DELETE SET NULL,
  nombre TEXT NOT NULL CHECK (length(trim(nombre)) BETWEEN 1 AND 120),
  cocinada_el DATE NOT NULL CHECK (isfinite(cocinada_el)),
  porciones NUMERIC NOT NULL CHECK (porciones > 0 AND porciones <= 500),
  descartadas NUMERIC NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT tandas_descartadas CHECK (descartadas >= 0 AND descartadas <= porciones)
);
COMMENT ON TABLE antojo.tandas IS 'Lo que se cocinó de una vez. Quedan: porciones - descartadas - suma de registros.tanda_porciones.';
COMMENT ON COLUMN antojo.tandas.descartadas IS 'Las que comió otra persona o se tiraron.';
CREATE INDEX IF NOT EXISTS tandas_dueno_idx ON antojo.tandas (dueno, cocinada_el);
CREATE INDEX IF NOT EXISTS tandas_comida_idx ON antojo.tandas (comida_id);

CREATE TABLE IF NOT EXISTS antojo.tanda_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dueno UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  tanda_id UUID NOT NULL REFERENCES antojo.tandas(id) ON DELETE CASCADE,
  alimento_id UUID REFERENCES antojo.alimentos(id) ON DELETE SET NULL,
  nombre TEXT NOT NULL CHECK (length(trim(nombre)) BETWEEN 1 AND 120),
  cantidad NUMERIC NOT NULL DEFAULT 1 CHECK (cantidad > 0 AND cantidad <= 1000000),
  porcion_nombre TEXT CHECK (length(trim(porcion_nombre)) BETWEEN 1 AND 60),
  gramos NUMERIC NOT NULL CHECK (gramos > 0 AND gramos <= 1000000),
  kcal NUMERIC CHECK (kcal BETWEEN 0 AND 10000000),
  proteinas_g NUMERIC CHECK (proteinas_g BETWEEN 0 AND 1000000),
  carbohidratos_g NUMERIC CHECK (carbohidratos_g BETWEEN 0 AND 1000000),
  grasas_g NUMERIC CHECK (grasas_g BETWEEN 0 AND 1000000),
  fibra_g NUMERIC CHECK (fibra_g BETWEEN 0 AND 1000000),
  sodio_mg NUMERIC CHECK (sodio_mg BETWEEN 0 AND 1000000000),
  calcio_mg NUMERIC CHECK (calcio_mg BETWEEN 0 AND 1000000000),
  hierro_mg NUMERIC CHECK (hierro_mg BETWEEN 0 AND 1000000000),
  orden SMALLINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
COMMENT ON TABLE antojo.tanda_items IS 'Copia de lo que llevó la tanda ENTERA, con lo que aportó cada cosa. Cambiar la receta después no la toca.';
CREATE INDEX IF NOT EXISTS tanda_items_dueno_idx ON antojo.tanda_items (dueno);
CREATE INDEX IF NOT EXISTS tanda_items_tanda_idx ON antojo.tanda_items (tanda_id);
CREATE INDEX IF NOT EXISTS tanda_items_alimento_idx ON antojo.tanda_items (alimento_id);

ALTER TABLE antojo.plan ADD COLUMN IF NOT EXISTS porciones NUMERIC NOT NULL DEFAULT 1 CHECK (porciones > 0 AND porciones <= 50);
ALTER TABLE antojo.plan ADD COLUMN IF NOT EXISTS tanda_id UUID REFERENCES antojo.tandas(id) ON DELETE SET NULL;
COMMENT ON COLUMN antojo.plan.porciones IS 'Cuántas porciones de la comida se piensan comer.';
COMMENT ON COLUMN antojo.plan.tanda_id IS 'Ya está cocinada: sale de esa tanda y no se compra, mientras alcance.';
CREATE INDEX IF NOT EXISTS plan_tanda_idx ON antojo.plan (tanda_id);
ALTER TABLE antojo.plan DROP CONSTRAINT IF EXISTS plan_a_ojo_o_habitual;
ALTER TABLE antojo.plan ADD CONSTRAINT plan_a_ojo_o_habitual
  CHECK ((comida_id IS NULL AND tanda_id IS NULL) OR (tamano IS NULL AND kcal IS NULL));

ALTER TABLE antojo.registros ADD COLUMN IF NOT EXISTS tanda_id UUID REFERENCES antojo.tandas(id) ON DELETE SET NULL;
ALTER TABLE antojo.registros ADD COLUMN IF NOT EXISTS tanda_porciones NUMERIC CHECK (tanda_porciones > 0 AND tanda_porciones <= 500);
COMMENT ON COLUMN antojo.registros.tanda_porciones IS 'Cuántas porciones de la tanda se llevó este registro.';
ALTER TABLE antojo.registros DROP CONSTRAINT IF EXISTS registros_tanda_con_porciones;
ALTER TABLE antojo.registros ADD CONSTRAINT registros_tanda_con_porciones CHECK (tanda_id IS NULL OR tanda_porciones IS NOT NULL);
CREATE INDEX IF NOT EXISTS registros_tanda_idx ON antojo.registros (tanda_id);

-- El margen es por las fracciones: tres veces 1/3 tiene que entrar en 1.
CREATE OR REPLACE FUNCTION antojo.controlar_porciones_del_registro()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE v_hay NUMERIC;
BEGIN
  -- Traba la tanda: dos registros a la vez no se llevan la misma porción.
  SELECT t.porciones - t.descartadas INTO v_hay FROM antojo.tandas t WHERE t.id = NEW.tanda_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'tanda_no_disponible' USING ERRCODE = '22023';
  END IF;
  IF NEW.tanda_porciones + (
    SELECT coalesce(sum(r.tanda_porciones), 0) FROM antojo.registros r WHERE r.tanda_id = NEW.tanda_id AND r.id <> NEW.id
  ) > v_hay + 0.01 THEN
    RAISE EXCEPTION 'sin_porciones' USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS controlar_porciones ON antojo.registros;
CREATE TRIGGER controlar_porciones BEFORE INSERT OR UPDATE OF tanda_id, tanda_porciones ON antojo.registros
  FOR EACH ROW WHEN (NEW.tanda_id IS NOT NULL) EXECUTE FUNCTION antojo.controlar_porciones_del_registro();

CREATE OR REPLACE FUNCTION antojo.controlar_porciones_de_la_tanda()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF (SELECT coalesce(sum(r.tanda_porciones), 0) FROM antojo.registros r WHERE r.tanda_id = NEW.id)
    > NEW.porciones - NEW.descartadas + 0.01 THEN
    RAISE EXCEPTION 'sin_porciones' USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS controlar_porciones ON antojo.tandas;
CREATE TRIGGER controlar_porciones BEFORE UPDATE OF porciones, descartadas ON antojo.tandas
  FOR EACH ROW EXECUTE FUNCTION antojo.controlar_porciones_de_la_tanda();

-- Cambiar qué se va a comer la suelta de la tanda, salvo que venga otra. Una app abierta de antes cambia solo `comida_id`.
-- Borrar la comida también la deja en NULL, pero desde otro trigger: ahí la tanda sigue valiendo.
CREATE OR REPLACE FUNCTION antojo.soltar_tanda_del_plan()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF pg_trigger_depth() = 1 AND NEW.comida_id IS DISTINCT FROM OLD.comida_id AND NEW.tanda_id = OLD.tanda_id THEN
    NEW.tanda_id := NULL;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS soltar_tanda ON antojo.plan;
CREATE TRIGGER soltar_tanda BEFORE UPDATE OF comida_id ON antojo.plan
  FOR EACH ROW WHEN (NEW.tanda_id IS NOT NULL) EXECUTE FUNCTION antojo.soltar_tanda_del_plan();

-- ── Cómo se compra un alimento ───────────────────────────────────────────────

ALTER TABLE antojo.alimentos ADD COLUMN IF NOT EXISTS rubro TEXT CHECK (rubro IN (
  'verduleria', 'carniceria', 'fiambreria', 'lacteos', 'panaderia', 'almacen', 'congelados', 'bebidas', 'otros', 'no_se_compra'));
ALTER TABLE antojo.alimentos ADD COLUMN IF NOT EXISTS compra_id UUID;
-- Sin SET NULL: al borrar el crudo, el factor pasaría a leerse como el de la cáscara de este.
ALTER TABLE antojo.alimentos DROP CONSTRAINT IF EXISTS alimentos_compra_id_fkey;
ALTER TABLE antojo.alimentos ADD CONSTRAINT alimentos_compra_id_fkey FOREIGN KEY (compra_id) REFERENCES antojo.alimentos(id);
ALTER TABLE antojo.alimentos ADD COLUMN IF NOT EXISTS compra_nombre TEXT CHECK (length(trim(compra_nombre)) BETWEEN 1 AND 120);
ALTER TABLE antojo.alimentos ADD COLUMN IF NOT EXISTS compra_factor NUMERIC CHECK (compra_factor >= 0.01 AND compra_factor <= 20);
COMMENT ON COLUMN antojo.alimentos.compra_id IS 'El alimento que se compra para tener este: su crudo si está cocido, la fruta si es jugo, el pan si es tostada.';
COMMENT ON COLUMN antojo.alimentos.compra_factor IS
  'Gramos a comprar por cada gramo de este: de compra_id si lo hay; si no, de compra_nombre o de él mismo (cáscara, hueso). Cocido y NULL = no se sabe.';
CREATE INDEX IF NOT EXISTS alimentos_compra_idx ON antojo.alimentos (compra_id);
ALTER TABLE antojo.alimentos DROP CONSTRAINT IF EXISTS alimentos_compra;
ALTER TABLE antojo.alimentos ADD CONSTRAINT alimentos_compra CHECK (
  (compra_id IS NULL OR (compra_id <> id AND compra_nombre IS NULL AND compra_factor IS NOT NULL))
  AND (compra_nombre IS NULL OR compra_factor IS NOT NULL)
  -- Solo el catálogo: en un alimento propio, compra_id dejaría preguntar si existe el de otra persona.
  AND (dueno IS NULL OR (compra_id IS NULL AND compra_nombre IS NULL AND compra_factor IS NULL)));

-- ── Lista de compras ─────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS antojo.listas (
  dueno UUID PRIMARY KEY DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  desde DATE NOT NULL CHECK (isfinite(desde)),
  hasta DATE NOT NULL CHECK (isfinite(hasta)),
  armada_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT listas_rango CHECK (hasta >= desde AND hasta - desde <= 31)
);
COMMENT ON TABLE antojo.listas IS 'De qué días del plan salió la lista de compras. Una por persona.';

CREATE TABLE IF NOT EXISTS antojo.lista_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dueno UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  origen TEXT NOT NULL CHECK (origen IN ('plan', 'mano')),
  clave TEXT CHECK (length(clave) <= 200),
  nombre TEXT NOT NULL CHECK (length(trim(nombre)) BETWEEN 1 AND 120),
  rubro TEXT NOT NULL DEFAULT 'otros' CHECK (rubro IN (
    'verduleria', 'carniceria', 'fiambreria', 'lacteos', 'panaderia', 'almacen', 'congelados', 'bebidas', 'otros')),
  gramos NUMERIC CHECK (gramos > 0 AND gramos <= 100000000),
  unidades NUMERIC CHECK (unidades > 0 AND unidades <= 100000000),
  unidad TEXT CHECK (length(trim(unidad)) BETWEEN 1 AND 60),
  cocido BOOLEAN NOT NULL DEFAULT false,
  cantidad TEXT CHECK (length(trim(cantidad)) BETWEEN 1 AND 60),
  tachado_en TIMESTAMPTZ CHECK (isfinite(tachado_en)),
  tachado_gramos NUMERIC CHECK (tachado_gramos > 0 AND tachado_gramos <= 100000000),
  quitado BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (dueno, clave),
  CONSTRAINT lista_items_segun_origen CHECK (CASE origen
    WHEN 'plan' THEN clave IS NOT NULL AND gramos IS NOT NULL
    ELSE clave IS NULL AND gramos IS NULL AND unidades IS NULL AND unidad IS NULL AND NOT cocido AND NOT quitado END)
);
COMMENT ON TABLE antojo.lista_items IS 'Lo que hay para comprar. Nombre y rubro son copia: la lista se usa sin conexión.';
COMMENT ON COLUMN antojo.lista_items.clave IS 'Qué se compra, para reconocerlo al rearmar la lista. NULL en lo agregado a mano.';
COMMENT ON COLUMN antojo.lista_items.cocido IS 'El peso es ya cocido: no hay equivalencia en crudo.';
COMMENT ON COLUMN antojo.lista_items.cantidad IS 'La que escribió la persona. Se muestra en lugar de la calculada.';
COMMENT ON COLUMN antojo.lista_items.tachado_gramos IS 'Para cuántos gramos se compró. Si después hacen falta más, la app avisa.';
COMMENT ON COLUMN antojo.lista_items.quitado IS 'La persona lo sacó: rearmar la lista no lo trae de vuelta.';

-- ── Permisos ─────────────────────────────────────────────────────────────────

ALTER TABLE antojo.tandas ENABLE ROW LEVEL SECURITY;
ALTER TABLE antojo.tanda_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE antojo.listas ENABLE ROW LEVEL SECURITY;
ALTER TABLE antojo.lista_items ENABLE ROW LEVEL SECURITY;

-- Mismas reglas que en antojo_esquema. `plan` y `registros` se repiten para sumar que la tanda también sea propia.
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
  c_tanda CONSTANT TEXT :=
    '(tanda_id IS NULL OR EXISTS (SELECT 1 FROM antojo.tandas t WHERE t.id = tanda_id AND t.dueno = (SELECT auth.uid())))';
  c_alimento CONSTANT TEXT :=
    '(alimento_id IS NULL OR EXISTS (SELECT 1 FROM antojo.alimentos a WHERE a.id = alimento_id AND (a.dueno IS NULL OR a.dueno = (SELECT auth.uid()))))';
  f RECORD;
  v_accion TEXT;
  v_nombre TEXT;
  v_clausulas TEXT;
BEGIN
  FOR f IN SELECT * FROM (VALUES
    ('tandas',      c_comida, '{select,insert,update,delete}'::text[]),
    ('tanda_items', c_tanda || ' AND ' || c_alimento, '{select,insert}'),
    ('listas',      NULL, '{select,insert,update,delete}'),
    ('lista_items', NULL, '{select,insert,update,delete}'),
    ('plan',        c_comida || ' AND ' || c_evento || ' AND ' || c_tanda, '{select,insert,update,delete}'),
    ('registros',   c_comida || ' AND ' || c_plan || ' AND ' || c_tanda, '{select,insert,update,delete}')
  ) v(tabla, extra, acciones)
  LOOP
    EXECUTE format('REVOKE ALL ON antojo.%I FROM PUBLIC, anon, authenticated, service_role', f.tabla);
    FOREACH v_accion IN ARRAY f.acciones LOOP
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

-- ── RPC ──────────────────────────────────────────────────────────────────────

-- Igual a la de antojo_reemplazo_atomico, más `rinde` y `preparacion`. Si no vienen, quedan como estaban: una app abierta de
-- antes no convierte una receta en habitual.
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

  INSERT INTO antojo.comidas (id, nombre, momento, favorita, rinde, preparacion)
  VALUES (v_id, p ->> 'nombre', p ->> 'momento', coalesce((p ->> 'favorita')::boolean, false),
    (p ->> 'rinde')::numeric, p ->> 'preparacion')
  ON CONFLICT (id) DO NOTHING;
  IF NOT FOUND THEN
    UPDATE antojo.comidas c
    SET nombre = p ->> 'nombre', momento = p ->> 'momento', favorita = coalesce((p ->> 'favorita')::boolean, c.favorita),
      rinde = CASE WHEN p ? 'rinde' THEN (p ->> 'rinde')::numeric ELSE c.rinde END,
      preparacion = CASE WHEN p ? 'preparacion' THEN p ->> 'preparacion' ELSE c.preparacion END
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

CREATE OR REPLACE FUNCTION antojo.cocinar(p JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_id UUID := (p ->> 'id')::uuid;
  v_veces NUMERIC := coalesce((p ->> 'veces')::numeric, 1);
  v_porciones NUMERIC;
  v_comida antojo.comidas;
  v_planeadas INTEGER;
BEGIN
  PERFORM antojo.exigir_escritura();
  IF v_id IS NULL THEN
    RAISE EXCEPTION 'falta_id' USING ERRCODE = '22023';
  END IF;
  -- Reintento: vale lo que se guardó la primera vez, aunque la receta ya no esté.
  PERFORM 1 FROM antojo.tandas t WHERE t.id = v_id;
  IF FOUND THEN
    RETURN jsonb_build_object('id', v_id, 'repetido', true, 'planeadas', 0);
  END IF;
  IF NOT (v_veces > 0 AND v_veces <= 50) THEN
    RAISE EXCEPTION 'porciones_invalidas' USING ERRCODE = '22023';
  END IF;
  -- Traba la receta: que no cambien los ingredientes entre que se lee cuánto rinde y se copian.
  SELECT * INTO v_comida FROM antojo.comidas c WHERE c.id = (p ->> 'comida_id')::uuid AND c.dueno = (SELECT auth.uid())
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'comida_no_disponible' USING ERRCODE = '22023';
  END IF;
  v_porciones := coalesce((p ->> 'porciones')::numeric, coalesce(v_comida.rinde, 1) * v_veces);
  IF NOT (v_porciones > 0 AND v_porciones <= 500) THEN
    RAISE EXCEPTION 'porciones_invalidas' USING ERRCODE = '22023';
  END IF;

  INSERT INTO antojo.tandas (id, comida_id, nombre, cocinada_el, porciones)
  VALUES (v_id, v_comida.id, v_comida.nombre, (p ->> 'cocinada_el')::date, v_porciones)
  ON CONFLICT (id) DO NOTHING;
  IF NOT FOUND THEN
    PERFORM 1 FROM antojo.tandas t WHERE t.id = v_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'id_en_uso' USING ERRCODE = '22023';
    END IF;
    RETURN jsonb_build_object('id', v_id, 'repetido', true, 'planeadas', 0);
  END IF;

  INSERT INTO antojo.tanda_items (tanda_id, alimento_id, nombre, cantidad, porcion_nombre, gramos,
    kcal, proteinas_g, carbohidratos_g, grasas_g, fibra_g, sodio_mg, calcio_mg, hierro_mg, orden)
  SELECT v_id, a.id, a.nombre, i.cantidad * v_veces, o.nombre, i.gramos * v_veces,
    a.kcal * i.gramos * v_veces / 100, a.proteinas_g * i.gramos * v_veces / 100,
    a.carbohidratos_g * i.gramos * v_veces / 100, a.grasas_g * i.gramos * v_veces / 100,
    a.fibra_g * i.gramos * v_veces / 100, a.sodio_mg * i.gramos * v_veces / 100,
    a.calcio_mg * i.gramos * v_veces / 100, a.hierro_mg * i.gramos * v_veces / 100, i.orden
  FROM antojo.ingredientes i
  JOIN antojo.alimentos a ON a.id = i.alimento_id
  LEFT JOIN antojo.porciones o ON o.id = i.porcion_id
  WHERE i.comida_id = v_comida.id;

  -- Lo planeado que va a salir de esta tanda: mismo plato, sin resolver y sin otra tanda.
  UPDATE antojo.plan pl SET tanda_id = v_id
  WHERE pl.id IN (SELECT (e.v #>> '{}')::uuid FROM jsonb_array_elements(
      CASE WHEN jsonb_typeof(p -> 'plan_ids') = 'array' THEN p -> 'plan_ids' ELSE '[]' END) e(v))
    AND pl.comida_id = v_comida.id AND pl.tanda_id IS NULL AND NOT pl.salteada
    AND NOT EXISTS (SELECT 1 FROM antojo.registros r WHERE r.plan_id = pl.id);
  GET DIAGNOSTICS v_planeadas = ROW_COUNT;
  RETURN jsonb_build_object('id', v_id, 'repetido', false, 'planeadas', v_planeadas);
END $$;
COMMENT ON FUNCTION antojo.cocinar(JSONB) IS
  'Crea una tanda desde una comida. p: {id, comida_id, cocinada_el, veces?, porciones?, plan_ids?}. Devuelve {id, repetido, planeadas}.';

-- Igual a la de antojo_plan_y_eventos, más `tanda_id` y `porciones`: con tanda, los ítems los pone la base. `por_porcion` dice que
-- quien la llama sabe de recetas y tandas, y que los ítems son los de lo comido.
CREATE OR REPLACE FUNCTION antojo.registrar_comida(p JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_id UUID := (p ->> 'id')::uuid;
  v_plan UUID := (p ->> 'plan_id')::uuid;
  v_tanda UUID := (p ->> 'tanda_id')::uuid;
  v_porciones NUMERIC := CASE WHEN p ->> 'tanda_id' IS NOT NULL THEN coalesce((p ->> 'porciones')::numeric, 1) END;
  v_comida UUID := (p ->> 'comida_id')::uuid;
  v_tipo TEXT := p ->> 'tipo';
  v_items JSONB := p -> 'items';
  v_total NUMERIC;
  v_previo UUID;
  v_dia DATE;
  v_n INTEGER;
BEGIN
  PERFORM antojo.exigir_escritura();
  IF v_id IS NULL THEN
    RAISE EXCEPTION 'falta_id' USING ERRCODE = '22023';
  END IF;

  -- Antes que nada: un reintento vale aunque ya no queden porciones, o se hayan borrado la tanda o la planeada.
  SELECT r.dia INTO v_dia FROM antojo.registros r WHERE r.id = v_id;
  IF FOUND THEN
    RETURN jsonb_build_object('id', v_id, 'dia', v_dia, 'repetido', true);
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

  IF v_tanda IS NOT NULL THEN
    IF v_tipo IS DISTINCT FROM 'detallado' THEN
      RAISE EXCEPTION 'items_invalidos' USING ERRCODE = '22023';
    END IF;
    IF NOT (v_porciones > 0 AND v_porciones <= 500) THEN
      RAISE EXCEPTION 'porciones_invalidas' USING ERRCODE = '22023';
    END IF;
    SELECT t.porciones, t.comida_id INTO v_total, v_comida FROM antojo.tandas t WHERE t.id = v_tanda FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'tanda_no_disponible' USING ERRCODE = '22023';
    END IF;
  ELSIF v_tipo = 'detallado' AND NOT coalesce((p ->> 'por_porcion')::boolean, false) AND (
    EXISTS (SELECT 1 FROM antojo.comidas c WHERE c.id = v_comida AND c.rinde <> 1)
    OR EXISTS (SELECT 1 FROM antojo.plan pl WHERE pl.id = v_plan AND pl.tanda_id IS NOT NULL)
  ) THEN
    -- Una app abierta de antes manda la receta entera como si fuera una porción, y no descuenta de la tanda.
    RAISE EXCEPTION 'app_desactualizada' USING ERRCODE = '22023';
  END IF;

  INSERT INTO antojo.registros (id, comido_en, zona, momento, nombre, tipo, tamano, comida_id, plan_id, tanda_id, tanda_porciones)
  VALUES (v_id, (p ->> 'comido_en')::timestamptz, p ->> 'zona', p ->> 'momento', p ->> 'nombre', v_tipo,
    p ->> 'tamano', v_comida, v_plan, v_tanda, v_porciones)
  ON CONFLICT (id) DO NOTHING
  RETURNING dia INTO v_dia;

  IF NOT FOUND THEN
    -- Reintento a la vez: vale lo que se guardó la primera vez. Si el id es de otra persona, RLS no deja verlo.
    SELECT r.dia INTO v_dia FROM antojo.registros r WHERE r.id = v_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'id_en_uso' USING ERRCODE = '22023';
    END IF;
    RETURN jsonb_build_object('id', v_id, 'dia', v_dia, 'repetido', true);
  END IF;

  IF v_tanda IS NOT NULL THEN
    -- El mínimo es para una pizca: redondeada a 0 no entraría.
    INSERT INTO antojo.registro_items (registro_id, alimento_id, nombre, cantidad, porcion_nombre, gramos,
      kcal, proteinas_g, carbohidratos_g, grasas_g, fibra_g, sodio_mg, calcio_mg, hierro_mg, orden)
    SELECT v_id, t.alimento_id, t.nombre, greatest(round(t.cantidad * v_porciones / v_total, 4), 0.0001), t.porcion_nombre,
      greatest(round(t.gramos * v_porciones / v_total, 4), 0.0001),
      round(t.kcal * v_porciones / v_total, 4), round(t.proteinas_g * v_porciones / v_total, 4),
      round(t.carbohidratos_g * v_porciones / v_total, 4), round(t.grasas_g * v_porciones / v_total, 4),
      round(t.fibra_g * v_porciones / v_total, 4), round(t.sodio_mg * v_porciones / v_total, 4),
      round(t.calcio_mg * v_porciones / v_total, 4), round(t.hierro_mg * v_porciones / v_total, 4), t.orden
    FROM antojo.tanda_items t WHERE t.tanda_id = v_tanda;
  ELSIF v_tipo = 'estimacion' THEN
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

-- Igual a la de antojo_plan_y_eventos, salvo que el nuevo también hereda la tanda. Si `p` trae `tanda_id`, vale lo de `p`: es un
-- cambio de porciones. Si no, cambiaron los ítems y la porción que se había llevado sigue contada.
CREATE OR REPLACE FUNCTION antojo.reemplazar_registro(p_viejos UUID[], p JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_id UUID := (p ->> 'id')::uuid;
  v_plan UUID;
  v_tanda UUID;
  v_porciones NUMERIC;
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
  SELECT r.tanda_id, r.tanda_porciones INTO v_tanda, v_porciones FROM antojo.registros r
  WHERE r.id = ANY (p_viejos) AND r.dueno = (SELECT auth.uid()) AND r.tanda_id IS NOT NULL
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

  -- Los ítems de una corrección parten de los que ya tenía el registro: también los de una app de antes son por porción.
  v_nuevo := antojo.registrar_comida(p || jsonb_build_object('plan_id', v_plan, 'por_porcion', true));
  -- Ese id ya era de otra comida: se deshace todo en vez de borrar la vieja sin cargar nada.
  IF (v_nuevo ->> 'repetido')::boolean THEN
    RAISE EXCEPTION 'id_en_uso' USING ERRCODE = '22023';
  END IF;
  IF v_tanda IS NOT NULL AND NOT p ? 'tanda_id' THEN
    UPDATE antojo.registros r SET tanda_id = v_tanda, tanda_porciones = v_porciones WHERE r.id = v_id;
  END IF;
  RETURN v_nuevo;
END $$;

CREATE OR REPLACE FUNCTION antojo.armar_lista(p JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_yo UUID := auth.uid();
  v_desde DATE := (p ->> 'desde')::date;
  v_hasta DATE := (p ->> 'hasta')::date;
  v_hasta_antes DATE;
  v_claves TEXT[];
  v_a_ojo INTEGER;
BEGIN
  PERFORM antojo.exigir_escritura();
  SELECT l.hasta INTO v_hasta_antes FROM antojo.listas l WHERE l.dueno = v_yo FOR UPDATE;
  -- También traba: dos dispositivos que la arman a la vez van de a uno.
  INSERT INTO antojo.listas AS l (desde, hasta) VALUES (v_desde, v_hasta)
  ON CONFLICT (dueno) DO UPDATE SET desde = excluded.desde, hasta = excluded.hasta, armada_en = now();

  -- «Lista nueva»: se va lo de la compra anterior. Lo agregado a mano que no se compró sigue haciendo falta.
  IF coalesce((p ->> 'nueva')::boolean, false) THEN
    DELETE FROM antojo.lista_items i WHERE i.dueno = v_yo AND (i.origen = 'plan' OR i.tachado_en IS NOT NULL);
  ELSIF v_hasta_antes < v_desde THEN
    -- La lista era para días que no se pisan con estos: lo que se compró entonces no cubre lo de ahora.
    UPDATE antojo.lista_items i SET tachado_en = NULL, tachado_gramos = NULL
    WHERE i.dueno = v_yo AND i.origen = 'plan' AND i.tachado_en IS NOT NULL;
  END IF;

  WITH queda AS (
    SELECT t.id, t.porciones - t.descartadas
      - coalesce((SELECT sum(r.tanda_porciones) FROM antojo.registros r WHERE r.tanda_id = t.id), 0) AS porciones
    FROM antojo.tandas t WHERE t.dueno = v_yo
  ), pendiente AS (
    -- Lo de una tanda ya está cocinado mientras alcance. Se reparte por fecha, desde hoy aunque la lista empiece después.
    SELECT pl.comida_id, pl.dia, pl.tanda_id, CASE WHEN pl.tanda_id IS NULL THEN pl.porciones
      ELSE least(pl.porciones, sum(pl.porciones) OVER (PARTITION BY pl.tanda_id ORDER BY pl.dia, pl.id) - q.porciones) END AS falta
    FROM antojo.plan pl
    LEFT JOIN queda q ON q.id = pl.tanda_id
    WHERE pl.dueno = v_yo AND pl.dia BETWEEN least(v_desde, (p ->> 'hoy')::date) AND v_hasta AND NOT pl.salteada
      AND NOT EXISTS (SELECT 1 FROM antojo.registros r WHERE r.plan_id = pl.id)
  ), por_cocinar AS (
    SELECT n.comida_id, n.falta FROM pendiente n WHERE n.dia >= v_desde AND (n.tanda_id IS NULL OR n.falta > 0.01)
  ), por_comida AS (
    SELECT n.comida_id, sum(n.falta) AS porciones FROM por_cocinar n WHERE n.comida_id IS NOT NULL GROUP BY n.comida_id
  ), usado AS (
    -- Una receta se cocina entera: las porciones planeadas dicen cuántas veces. El margen es por las fracciones.
    SELECT i.alimento_id,
      sum(i.gramos * CASE WHEN c.rinde IS NULL THEN u.porciones ELSE greatest(1, ceil((u.porciones - 0.01) / c.rinde)) END) AS gramos
    FROM por_comida u
    JOIN antojo.comidas c ON c.id = u.comida_id
    JOIN antojo.ingredientes i ON i.comida_id = c.id
    GROUP BY i.alimento_id
  ), pasado AS (
    SELECT
      CASE WHEN a.compra_id IS NULL AND a.compra_nombre IS NOT NULL AND a.estado = 'cocido'
        THEN 'n:' || lower(a.compra_nombre) ELSE d.id::text END AS clave,
      coalesce(a.compra_nombre, d.compra_nombre, d.nombre) AS nombre,
      coalesce(d.rubro, 'otros') AS rubro,
      CASE WHEN a.compra_id IS NOT NULL THEN u.gramos * a.compra_factor * coalesce(d.compra_factor, 1)
        ELSE u.gramos * coalesce(a.compra_factor, 1) END AS gramos,
      -- Las unidades salen de lo que se come: el peso de una unidad es sin cáscara.
      CASE WHEN a.compra_id IS NOT NULL THEN u.gramos * a.compra_factor ELSE u.gramos END / un.gramos AS unidades,
      un.nombre AS unidad,
      a.estado = 'cocido' AND a.compra_factor IS NULL AS cocido
    FROM usado u
    JOIN antojo.alimentos a ON a.id = u.alimento_id
    JOIN antojo.alimentos d ON d.id = coalesce(a.compra_id, a.id)
    LEFT JOIN LATERAL (
      SELECT o.nombre, o.gramos FROM antojo.porciones o
      WHERE o.alimento_id = d.id AND o.nombre ~* '^unidad'
      ORDER BY o.predeterminada DESC, o.orden, o.id LIMIT 1
    ) un ON true
    WHERE d.rubro IS DISTINCT FROM 'no_se_compra'
  ), puesto AS (
    INSERT INTO antojo.lista_items AS l (origen, clave, nombre, rubro, gramos, unidades, unidad, cocido)
    SELECT 'plan', clave, min(nombre), min(rubro), greatest(round(sum(gramos), 2), 0.01),
      -- Una suma a la que le falta una parte mentiría: o todas tienen unidad, o ninguna.
      CASE WHEN count(unidades) = count(*) THEN greatest(round(sum(unidades), 2), 0.01) END,
      CASE WHEN count(unidades) = count(*) THEN min(unidad) END, bool_or(cocido)
    FROM pasado GROUP BY clave
    ON CONFLICT (dueno, clave) DO UPDATE SET nombre = excluded.nombre, rubro = excluded.rubro, gramos = excluded.gramos,
      unidades = excluded.unidades, unidad = excluded.unidad, cocido = excluded.cocido
    RETURNING l.clave
  )
  SELECT coalesce(array_agg(clave), '{}'), (SELECT count(*) FROM por_cocinar n WHERE n.comida_id IS NULL)
  INTO v_claves, v_a_ojo FROM puesto;

  DELETE FROM antojo.lista_items i
  WHERE i.dueno = v_yo AND i.origen = 'plan' AND i.tachado_en IS NULL AND i.clave <> ALL (v_claves);

  RETURN jsonb_build_object('items', cardinality(v_claves), 'a_ojo', v_a_ojo);
END $$;
COMMENT ON FUNCTION antojo.armar_lista(JSONB) IS
  'Arma o rearma la lista de compras propia desde el plan. p: {desde, hasta, hoy?, nueva?}. Devuelve {items, a_ojo}: a_ojo son las planeadas sin ingredientes.';

REVOKE ALL ON FUNCTION antojo.cocinar(JSONB), antojo.armar_lista(JSONB), antojo.controlar_porciones_del_registro(),
  antojo.controlar_porciones_de_la_tanda(), antojo.soltar_tanda_del_plan() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION antojo.cocinar(JSONB), antojo.armar_lista(JSONB) TO authenticated;

-- Igual a la de antojo_ia, más las tablas nuevas.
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
  DELETE FROM antojo.tandas WHERE dueno = v_yo;
  DELETE FROM antojo.lista_items WHERE dueno = v_yo;
  DELETE FROM antojo.listas WHERE dueno = v_yo;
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
  WHERE schemaname = 'antojo' AND tablename IN ('tandas', 'tanda_items', 'listas', 'lista_items', 'plan', 'registros') AND (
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
