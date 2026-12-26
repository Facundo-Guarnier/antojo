-- supabase/migrations-draft/antojo_esquema.sql
-- ============================================================
-- antojo: catálogo de alimentos, comidas habituales, lo comido, cierre del día y objetivos (etapa 1).
--
-- REQUIERE (de guarnold-id): `plataforma.has_app_access()`, `plataforma.exponer_esquema()` y la fila 'antojo' de
-- `plataforma.apps`. Modelo: docs/dominio.md. Acceso por app: guarnold-hub/docs/acceso-por-app.md.
--
-- Reglas que este archivo hace cumplir:
--   - Cada persona ve y escribe solo lo suyo. El catálogo (alimentos con `dueno` NULL) se lee y no se escribe.
--   - Toda policy exige acceso a la app y, si la cuenta tiene verificación en dos pasos, una sesión aal2.
--   - Sin consentimiento vigente no se crea ni se modifica nada, salvo `preferencias` (ahí se da). Borrar no lo pide:
--     quien lo retira tiene que poder llevarse lo suyo.
--   - Un nutriente que no se conoce es NULL, nunca 0.
--   - Lo comido guarda una copia de sus nutrientes: cambiar o borrar un alimento no la toca.
--   - Los topes de los CHECK numéricos también rechazan 'NaN' e 'Infinity', que para Postgres son >= 0.
-- ============================================================

CREATE SCHEMA IF NOT EXISTS antojo;
COMMENT ON SCHEMA antojo IS 'Antojo: comidas, registro de lo comido y sensaciones. Datos íntimos sin cifrar. Ver docs/dominio.md del repo.';
REVOKE ALL ON SCHEMA antojo FROM PUBLIC, anon, service_role;
GRANT USAGE ON SCHEMA antojo TO authenticated;

-- ── Funciones que usan las tablas ────────────────────────────────────────────

CREATE OR REPLACE FUNCTION antojo.dia_logico(p_instante TIMESTAMPTZ, p_zona TEXT)
RETURNS DATE
LANGUAGE sql
IMMUTABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT ((p_instante AT TIME ZONE p_zona) - INTERVAL '4 hours')::date;
$$;
COMMENT ON FUNCTION antojo.dia_logico(TIMESTAMPTZ, TEXT) IS
  'Día al que pertenece un instante. Corta a las 04:00 del reloj local: lo de las 03:59 es del día anterior.';

CREATE OR REPLACE FUNCTION antojo.al_actualizar()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION antojo.calcular_dia_del_registro()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  NEW.dia := antojo.dia_logico(NEW.comido_en, NEW.zona);
  RETURN NEW;
END $$;

-- La fecha del consentimiento la pone la base: si la mandara el cliente no probaría nada.
CREATE OR REPLACE FUNCTION antojo.fechar_consentimiento()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF NEW.consentimiento_version IS NULL THEN
    NEW.consentimiento_en := NULL;
  ELSIF TG_OP = 'UPDATE' AND NEW.consentimiento_version IS NOT DISTINCT FROM OLD.consentimiento_version THEN
    NEW.consentimiento_en := OLD.consentimiento_en;
  ELSE
    NEW.consentimiento_en := now();
  END IF;
  RETURN NEW;
END $$;

-- ── Tablas ───────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS antojo.alimentos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dueno UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  nombre TEXT NOT NULL CHECK (length(trim(nombre)) BETWEEN 1 AND 120),
  sinonimos TEXT[] NOT NULL DEFAULT '{}' CHECK (cardinality(sinonimos) <= 30),
  estado TEXT NOT NULL CHECK (estado IN ('crudo', 'cocido', 'listo')),
  kcal NUMERIC CHECK (kcal BETWEEN 0 AND 1000),
  proteinas_g NUMERIC CHECK (proteinas_g BETWEEN 0 AND 100),
  carbohidratos_g NUMERIC CHECK (carbohidratos_g BETWEEN 0 AND 100),
  grasas_g NUMERIC CHECK (grasas_g BETWEEN 0 AND 100),
  fibra_g NUMERIC CHECK (fibra_g BETWEEN 0 AND 100),
  sodio_mg NUMERIC CHECK (sodio_mg BETWEEN 0 AND 100000),
  calcio_mg NUMERIC CHECK (calcio_mg BETWEEN 0 AND 100000),
  hierro_mg NUMERIC CHECK (hierro_mg BETWEEN 0 AND 100000),
  origen TEXT NOT NULL DEFAULT 'manual' CHECK (origen IN ('usda_sr', 'usda_fndds', 'etiqueta', 'manual')),
  origen_codigo TEXT CHECK (length(origen_codigo) <= 60),
  revision TEXT NOT NULL DEFAULT 'sin_revisar' CHECK (revision IN ('sin_revisar', 'revisado')),
  archivado_en TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
COMMENT ON TABLE antojo.alimentos IS 'Nutrientes por 100 g. dueno NULL = catálogo común, que solo cambia por migración. Nutriente NULL = sin dato.';

CREATE UNIQUE INDEX IF NOT EXISTS alimentos_catalogo_unico
  ON antojo.alimentos (origen, origen_codigo, nombre) NULLS NOT DISTINCT WHERE dueno IS NULL;
CREATE INDEX IF NOT EXISTS alimentos_dueno_idx ON antojo.alimentos (dueno);

CREATE TABLE IF NOT EXISTS antojo.porciones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  alimento_id UUID NOT NULL REFERENCES antojo.alimentos(id) ON DELETE CASCADE,
  nombre TEXT NOT NULL CHECK (length(trim(nombre)) BETWEEN 1 AND 60),
  gramos NUMERIC NOT NULL CHECK (gramos > 0 AND gramos <= 100000),
  orden SMALLINT NOT NULL DEFAULT 0,
  predeterminada BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (alimento_id, id)
);

CREATE TABLE IF NOT EXISTS antojo.comidas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dueno UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  nombre TEXT NOT NULL CHECK (length(trim(nombre)) BETWEEN 1 AND 120),
  momento TEXT CHECK (momento IN ('desayuno', 'almuerzo', 'merienda', 'cena', 'colacion')),
  favorita BOOLEAN NOT NULL DEFAULT false,
  archivada_en TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
COMMENT ON TABLE antojo.comidas IS 'Comidas habituales: un conjunto de ingredientes que se registra de una vez.';
CREATE INDEX IF NOT EXISTS comidas_dueno_idx ON antojo.comidas (dueno);

-- alimento_id: NO ACTION en vez de RESTRICT. Los dos impiden borrar un alimento en uso, pero RESTRICT no espera al
-- final de la sentencia y haría fallar el borrado de la cuenta, que se lleva alimentos y comidas a la vez. Por lo mismo
-- hay `dueno` acá: la cuenta borra los ingredientes directo, sin depender del orden en que se borren comidas y alimentos.
-- La porción se referencia junto con su alimento: no puede ser la de otro.
CREATE TABLE IF NOT EXISTS antojo.ingredientes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dueno UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  comida_id UUID NOT NULL REFERENCES antojo.comidas(id) ON DELETE CASCADE,
  alimento_id UUID NOT NULL REFERENCES antojo.alimentos(id) ON DELETE NO ACTION,
  porcion_id UUID,
  cantidad NUMERIC NOT NULL DEFAULT 1 CHECK (cantidad > 0 AND cantidad <= 10000),
  gramos NUMERIC NOT NULL CHECK (gramos > 0 AND gramos <= 100000),
  orden SMALLINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (alimento_id, porcion_id) REFERENCES antojo.porciones(alimento_id, id) ON DELETE SET NULL (porcion_id)
);
CREATE INDEX IF NOT EXISTS ingredientes_dueno_idx ON antojo.ingredientes (dueno);
CREATE INDEX IF NOT EXISTS ingredientes_comida_idx ON antojo.ingredientes (comida_id);
CREATE INDEX IF NOT EXISTS ingredientes_alimento_idx ON antojo.ingredientes (alimento_id, porcion_id);

-- La zona es un nombre IANA. AT TIME ZONE también acepta reglas POSIX ('Foo/Bar+3'), que el CHECK deja afuera; un
-- nombre con buena forma que no existe lo rechaza el cálculo del día.
CREATE TABLE IF NOT EXISTS antojo.registros (
  id UUID PRIMARY KEY,
  dueno UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  comido_en TIMESTAMPTZ NOT NULL CHECK (isfinite(comido_en)),
  zona TEXT NOT NULL CHECK (
    zona IN ('UTC', 'GMT')
    OR zona ~ '^Etc/GMT[+-][0-9]{1,2}$'
    OR zona ~ '^[A-Za-z_]+(/[A-Za-z_]+(-[A-Za-z_]+)*){1,2}$'
  ),
  dia DATE NOT NULL,
  momento TEXT NOT NULL CHECK (momento IN ('desayuno', 'almuerzo', 'merienda', 'cena', 'colacion')),
  nombre TEXT NOT NULL CHECK (length(trim(nombre)) BETWEEN 1 AND 120),
  tipo TEXT NOT NULL CHECK (tipo IN ('detallado', 'estimacion')),
  tamano TEXT CHECK (tamano IN ('chica', 'normal', 'grande')),
  comida_id UUID REFERENCES antojo.comidas(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
COMMENT ON COLUMN antojo.registros.id IS 'Lo genera el cliente: reintentar el mismo registro no lo duplica.';
COMMENT ON COLUMN antojo.registros.dia IS 'Lo calcula un trigger con antojo.dia_logico(); lo que mande el cliente se pisa.';
CREATE INDEX IF NOT EXISTS registros_dueno_dia_idx ON antojo.registros (dueno, dia);
CREATE INDEX IF NOT EXISTS registros_comida_idx ON antojo.registros (comida_id);

CREATE TABLE IF NOT EXISTS antojo.registro_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dueno UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  registro_id UUID NOT NULL REFERENCES antojo.registros(id) ON DELETE CASCADE,
  alimento_id UUID REFERENCES antojo.alimentos(id) ON DELETE SET NULL,
  nombre TEXT NOT NULL CHECK (length(trim(nombre)) BETWEEN 1 AND 120),
  cantidad NUMERIC NOT NULL DEFAULT 1 CHECK (cantidad > 0 AND cantidad <= 10000),
  porcion_nombre TEXT CHECK (length(trim(porcion_nombre)) BETWEEN 1 AND 60),
  gramos NUMERIC CHECK (gramos > 0 AND gramos <= 100000),
  kcal NUMERIC CHECK (kcal BETWEEN 0 AND 1000000),
  proteinas_g NUMERIC CHECK (proteinas_g BETWEEN 0 AND 100000),
  carbohidratos_g NUMERIC CHECK (carbohidratos_g BETWEEN 0 AND 100000),
  grasas_g NUMERIC CHECK (grasas_g BETWEEN 0 AND 100000),
  fibra_g NUMERIC CHECK (fibra_g BETWEEN 0 AND 100000),
  sodio_mg NUMERIC CHECK (sodio_mg BETWEEN 0 AND 100000000),
  calcio_mg NUMERIC CHECK (calcio_mg BETWEEN 0 AND 100000000),
  hierro_mg NUMERIC CHECK (hierro_mg BETWEEN 0 AND 100000000),
  orden SMALLINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (alimento_id IS NULL OR gramos IS NOT NULL)
);
COMMENT ON TABLE antojo.registro_items IS 'Copia de lo que aportó cada cosa comida (no es por 100 g). Nutriente NULL = sin dato: el total es parcial.';
CREATE INDEX IF NOT EXISTS registro_items_dueno_idx ON antojo.registro_items (dueno);
CREATE INDEX IF NOT EXISTS registro_items_registro_idx ON antojo.registro_items (registro_id);
CREATE INDEX IF NOT EXISTS registro_items_alimento_idx ON antojo.registro_items (alimento_id);

CREATE TABLE IF NOT EXISTS antojo.dias (
  dueno UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  dia DATE NOT NULL CHECK (isfinite(dia)),
  completo BOOLEAN NOT NULL DEFAULT false,
  sueno_horas NUMERIC CHECK (sueno_horas BETWEEN 0 AND 24),
  sueno_calidad SMALLINT CHECK (sueno_calidad BETWEEN 1 AND 5),
  notas TEXT CHECK (length(notas) <= 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (dueno, dia)
);
COMMENT ON COLUMN antojo.dias.completo IS 'Lo marca la persona. Solo los días completos entran en promedios.';

CREATE TABLE IF NOT EXISTS antojo.sensaciones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dueno UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  dia DATE NOT NULL CHECK (isfinite(dia)),
  grupo TEXT NOT NULL CHECK (grupo IN ('energia', 'digestion', 'deseo')),
  valor SMALLINT NOT NULL CHECK (valor BETWEEN 1 AND 5),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (dueno, dia, grupo)
);

CREATE TABLE IF NOT EXISTS antojo.objetivos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dueno UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  vigente_desde DATE NOT NULL CHECK (isfinite(vigente_desde)),
  kcal NUMERIC CHECK (kcal > 0 AND kcal <= 100000),
  proteinas_g NUMERIC CHECK (proteinas_g > 0 AND proteinas_g <= 10000),
  carbohidratos_g NUMERIC CHECK (carbohidratos_g > 0 AND carbohidratos_g <= 10000),
  grasas_g NUMERIC CHECK (grasas_g > 0 AND grasas_g <= 10000),
  fibra_g NUMERIC CHECK (fibra_g > 0 AND fibra_g <= 10000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (dueno, vigente_desde)
);

CREATE TABLE IF NOT EXISTS antojo.preferencias (
  dueno UUID PRIMARY KEY DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  ocultar_numeros BOOLEAN NOT NULL DEFAULT false,
  consentimiento_en TIMESTAMPTZ,
  consentimiento_version INTEGER CHECK (consentimiento_version > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
COMMENT ON COLUMN antojo.preferencias.consentimiento_version IS 'Versión del texto aceptado. NULL = no lo dio o lo retiró. La fecha la pone un trigger.';

ALTER TABLE antojo.alimentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE antojo.porciones ENABLE ROW LEVEL SECURITY;
ALTER TABLE antojo.comidas ENABLE ROW LEVEL SECURITY;
ALTER TABLE antojo.ingredientes ENABLE ROW LEVEL SECURITY;
ALTER TABLE antojo.registros ENABLE ROW LEVEL SECURITY;
ALTER TABLE antojo.registro_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE antojo.dias ENABLE ROW LEVEL SECURITY;
ALTER TABLE antojo.sensaciones ENABLE ROW LEVEL SECURITY;
ALTER TABLE antojo.objetivos ENABLE ROW LEVEL SECURITY;
ALTER TABLE antojo.preferencias ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE t TEXT;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'antojo' LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS al_actualizar ON antojo.%I', t);
    EXECUTE format('CREATE TRIGGER al_actualizar BEFORE UPDATE ON antojo.%I FOR EACH ROW EXECUTE FUNCTION antojo.al_actualizar()', t);
  END LOOP;

  DROP TRIGGER IF EXISTS calcular_dia ON antojo.registros;
  CREATE TRIGGER calcular_dia BEFORE INSERT OR UPDATE ON antojo.registros
    FOR EACH ROW EXECUTE FUNCTION antojo.calcular_dia_del_registro();

  DROP TRIGGER IF EXISTS fechar_consentimiento ON antojo.preferencias;
  CREATE TRIGGER fechar_consentimiento BEFORE INSERT OR UPDATE ON antojo.preferencias
    FOR EACH ROW EXECUTE FUNCTION antojo.fechar_consentimiento();
END $$;

-- ── Quién puede ──────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION antojo.mfa_cumplido()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER -- `auth.mfa_factors` no es legible por `authenticated`
SET search_path = ''
AS $$
  SELECT NOT EXISTS (
           SELECT 1 FROM auth.mfa_factors f
           WHERE f.user_id = (SELECT auth.uid()) AND f.status = 'verified'
         )
      OR coalesce((SELECT auth.jwt()) ->> 'aal', 'aal1') = 'aal2';
$$;
COMMENT ON FUNCTION antojo.mfa_cumplido() IS
  'true si la cuenta no tiene verificación en dos pasos, o si la sesión pasó el código (aal2).';

CREATE OR REPLACE FUNCTION antojo.puede_usar()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT plataforma.has_app_access('antojo') AND antojo.mfa_cumplido();
$$;
COMMENT ON FUNCTION antojo.puede_usar() IS 'Acceso vigente a la app y segundo paso cumplido. La usan las RPC; las policies repiten la condición.';

CREATE OR REPLACE FUNCTION antojo.tengo_acceso()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT plataforma.has_app_access('antojo');
$$;
COMMENT ON FUNCTION antojo.tengo_acceso() IS
  'true si la cuenta tiene acceso vigente a Antojo. Es para elegir la pantalla: la regla real son las policies.';

CREATE OR REPLACE FUNCTION antojo.consentimiento_version_vigente()
RETURNS INTEGER
LANGUAGE sql
IMMUTABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT 1;
$$;
COMMENT ON FUNCTION antojo.consentimiento_version_vigente() IS
  'Versión del texto de consentimiento que vale hoy. Subirla en una migración obliga a todos a aceptar de nuevo.';

CREATE OR REPLACE FUNCTION antojo.consintio()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM antojo.preferencias p
    WHERE p.dueno = (SELECT auth.uid())
      AND p.consentimiento_version = antojo.consentimiento_version_vigente()
  );
$$;
COMMENT ON FUNCTION antojo.consintio() IS 'true si la persona aceptó la versión vigente del consentimiento.';

-- ── Policies ─────────────────────────────────────────────────────────────────

DO $$
DECLARE
  c_puede CONSTANT TEXT := '(SELECT plataforma.has_app_access(''antojo'')) AND (SELECT antojo.mfa_cumplido())';
  c_consintio CONSTANT TEXT := '(SELECT antojo.consintio())';
  c_propio CONSTANT TEXT := 'dueno = (SELECT auth.uid())';
  c_alimento_visible CONSTANT TEXT :=
    'EXISTS (SELECT 1 FROM antojo.alimentos a WHERE a.id = alimento_id AND (a.dueno IS NULL OR a.dueno = (SELECT auth.uid())))';
  c_alimento_propio CONSTANT TEXT :=
    'EXISTS (SELECT 1 FROM antojo.alimentos a WHERE a.id = alimento_id AND a.dueno = (SELECT auth.uid()))';
  c_comida_propia CONSTANT TEXT :=
    'EXISTS (SELECT 1 FROM antojo.comidas c WHERE c.id = comida_id AND c.dueno = (SELECT auth.uid()))';
  c_registro_propio CONSTANT TEXT :=
    'EXISTS (SELECT 1 FROM antojo.registros r WHERE r.id = registro_id AND r.dueno = (SELECT auth.uid()))';
  f RECORD;
  v_accion TEXT;
  v_nombre TEXT;
  v_clausulas TEXT;
BEGIN
  -- `ve`: qué filas lee. `suya`: cuáles puede tocar. `extra`: qué más se le pide a lo que escribe.
  FOR f IN SELECT * FROM (VALUES
    ('alimentos',      '(dueno IS NULL OR ' || c_propio || ')', c_propio, NULL, true, '{select,insert,update,delete}'::text[]),
    ('porciones',      c_alimento_visible, c_alimento_propio, NULL, true, '{select,insert,update,delete}'),
    ('comidas',        c_propio, c_propio, NULL, true, '{select,insert,update,delete}'),
    ('ingredientes',   c_propio, c_propio, c_comida_propia || ' AND ' || c_alimento_visible, true, '{select,insert,delete}'),
    ('registros',      c_propio, c_propio, '(comida_id IS NULL OR ' || c_comida_propia || ')', true, '{select,insert,update,delete}'),
    ('registro_items', c_propio, c_propio, c_registro_propio || ' AND (alimento_id IS NULL OR ' || c_alimento_visible || ')', true, '{select,insert}'),
    ('dias',           c_propio, c_propio, NULL, true, '{select,insert,update,delete}'),
    ('sensaciones',    c_propio, c_propio, NULL, true, '{select,insert,update,delete}'),
    ('objetivos',      c_propio, c_propio, NULL, true, '{select,insert,update,delete}'),
    ('preferencias',   c_propio, c_propio, NULL, false, '{select,insert,update,delete}')
  ) v(tabla, ve, suya, extra, pide_consentimiento, acciones)
  LOOP
    EXECUTE format('REVOKE ALL ON antojo.%I FROM PUBLIC, anon, authenticated, service_role', f.tabla);
    FOREACH v_accion IN ARRAY f.acciones LOOP
      v_nombre := f.tabla || '_' || v_accion;
      v_clausulas := '';
      IF v_accion <> 'insert' THEN
        v_clausulas := format(' USING (%s AND %s)', CASE v_accion WHEN 'select' THEN f.ve ELSE f.suya END, c_puede);
      END IF;
      IF v_accion IN ('insert', 'update') THEN
        v_clausulas := v_clausulas || format(' WITH CHECK (%s)', concat_ws(' AND ', f.suya, f.extra, c_puede,
          CASE WHEN f.pide_consentimiento THEN c_consintio END));
      END IF;
      EXECUTE format('DROP POLICY IF EXISTS %I ON antojo.%I', v_nombre, f.tabla);
      EXECUTE format('CREATE POLICY %I ON antojo.%I FOR %s TO authenticated%s', v_nombre, f.tabla, v_accion, v_clausulas);
      EXECUTE format('GRANT %s ON antojo.%I TO authenticated', v_accion, f.tabla);
    END LOOP;
  END LOOP;
END $$;

-- ── RPC ──────────────────────────────────────────────────────────────────────

-- Falla con un motivo legible antes de que RLS conteste lo mismo sin decir cuál de las tres cosas faltó.
CREATE OR REPLACE FUNCTION antojo.exigir_escritura()
RETURNS VOID
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF NOT antojo.puede_usar() THEN
    RAISE EXCEPTION 'sin_acceso' USING ERRCODE = '42501';
  END IF;
  IF NOT antojo.consintio() THEN
    RAISE EXCEPTION 'sin_consentimiento' USING ERRCODE = '42501';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION antojo.registrar_comida(p JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_id UUID := (p ->> 'id')::uuid;
  v_tipo TEXT := p ->> 'tipo';
  v_items JSONB := p -> 'items';
  v_dia DATE;
  v_n INTEGER;
BEGIN
  PERFORM antojo.exigir_escritura();
  IF v_id IS NULL THEN
    RAISE EXCEPTION 'falta_id' USING ERRCODE = '22023';
  END IF;

  INSERT INTO antojo.registros (id, comido_en, zona, momento, nombre, tipo, tamano, comida_id)
  VALUES (v_id, (p ->> 'comido_en')::timestamptz, p ->> 'zona', p ->> 'momento', p ->> 'nombre', v_tipo,
    p ->> 'tamano', (p ->> 'comida_id')::uuid)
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

  RETURN jsonb_build_object('id', v_id, 'dia', v_dia, 'repetido', false);
END $$;
COMMENT ON FUNCTION antojo.registrar_comida(JSONB) IS
  'Registra lo comido y copia los nutrientes desde el catálogo. Atómica e idempotente por id. Formato: docs/dominio.md.';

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
  SELECT v_id, a.id, (e.v ->> 'porcion_id')::uuid, coalesce((e.v ->> 'cantidad')::numeric, 1), (e.v ->> 'gramos')::numeric, e.n - 1
  FROM jsonb_array_elements(v_ingredientes) WITH ORDINALITY e(v, n)
  JOIN antojo.alimentos a ON a.id = (e.v ->> 'alimento_id')::uuid AND (a.dueno IS NULL OR a.dueno = (SELECT auth.uid()));
  GET DIAGNOSTICS v_n = ROW_COUNT;
  IF v_n <> jsonb_array_length(v_ingredientes) THEN
    RAISE EXCEPTION 'alimento_no_disponible' USING ERRCODE = '22023';
  END IF;
  RETURN v_id;
END $$;
COMMENT ON FUNCTION antojo.guardar_comida(JSONB) IS
  'Crea una comida habitual o reemplaza una propia con todos sus ingredientes. Atómica. Formato: docs/dominio.md.';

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
  DELETE FROM antojo.comidas WHERE dueno = v_yo;
  DELETE FROM antojo.alimentos WHERE dueno = v_yo;
  DELETE FROM antojo.dias WHERE dueno = v_yo;
  DELETE FROM antojo.sensaciones WHERE dueno = v_yo;
  DELETE FROM antojo.objetivos WHERE dueno = v_yo;
  DELETE FROM antojo.preferencias WHERE dueno = v_yo;
END $$;
COMMENT ON FUNCTION antojo.borrar_mis_datos() IS
  'Borrado físico de todo lo propio en Antojo, también las preferencias y el consentimiento. No borra la cuenta.';

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA antojo FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION
  antojo.dia_logico(TIMESTAMPTZ, TEXT),
  antojo.mfa_cumplido(),
  antojo.puede_usar(),
  antojo.tengo_acceso(),
  antojo.consentimiento_version_vigente(),
  antojo.consintio(),
  antojo.exigir_escritura(),
  antojo.registrar_comida(JSONB),
  antojo.guardar_comida(JSONB),
  antojo.borrar_mis_datos()
TO authenticated;

-- ── Control contra la base: si algo sobra o falta, no se aplica nada ─────────

DO $$
DECLARE v_mal TEXT;
BEGIN
  SELECT string_agg(relname, ', ') INTO v_mal FROM pg_class
  WHERE relnamespace = 'antojo'::regnamespace AND relkind IN ('r', 'p') AND NOT relrowsecurity;
  IF v_mal IS NOT NULL THEN RAISE EXCEPTION 'antojo: tablas sin RLS: %', v_mal; END IF;

  SELECT string_agg(tablename || '.' || policyname, ', ') INTO v_mal FROM pg_policies
  WHERE schemaname = 'antojo' AND (
    roles <> '{authenticated}' OR permissive <> 'PERMISSIVE'
    OR (qual IS NOT NULL AND NOT (qual ~ 'has_app_access' AND qual ~ 'mfa_cumplido' AND qual ~ 'auth\.uid'))
    OR (with_check IS NOT NULL AND NOT (with_check ~ 'has_app_access' AND with_check ~ 'mfa_cumplido' AND with_check ~ 'auth\.uid'))
    OR (with_check IS NOT NULL AND tablename <> 'preferencias' AND with_check !~ 'consintio'));
  IF v_mal IS NOT NULL THEN RAISE EXCEPTION 'antojo: policies sin alguna de las reglas: %', v_mal; END IF;

  -- Permiso de tabla y policy van de a pares: lo que tiene uno sin la otra sobra o no anda.
  SELECT string_agg(coalesce(g.que, p.que), ', ') INTO v_mal
  FROM (
    SELECT c.relname || ' ' || v.accion AS que
    FROM pg_class c CROSS JOIN (VALUES ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE')) v(accion)
    WHERE c.relnamespace = 'antojo'::regnamespace AND c.relkind IN ('r', 'p') AND has_table_privilege('authenticated', c.oid, v.accion)
  ) g
  FULL JOIN (SELECT tablename || ' ' || cmd AS que FROM pg_policies WHERE schemaname = 'antojo') p ON p.que = g.que
  WHERE g.que IS NULL OR p.que IS NULL;
  IF v_mal IS NOT NULL THEN RAISE EXCEPTION 'antojo: permiso sin policy o policy sin permiso: %', v_mal; END IF;

  SELECT string_agg(r.rol || ' ' || v.accion || ' ' || c.relname, ', ') INTO v_mal
  FROM pg_class c
  CROSS JOIN (VALUES ('anon'), ('authenticated'), ('service_role')) r(rol)
  CROSS JOIN (VALUES ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'), ('TRIGGER')) v(accion)
  WHERE c.relnamespace = 'antojo'::regnamespace AND c.relkind IN ('r', 'p', 'v', 'm')
    AND has_table_privilege(r.rol, c.oid, v.accion)
    AND NOT (r.rol = 'authenticated' AND v.accion IN ('SELECT', 'INSERT', 'UPDATE', 'DELETE'));
  IF v_mal IS NOT NULL THEN RAISE EXCEPTION 'antojo: permisos de más sobre tablas: %', v_mal; END IF;

  IF has_schema_privilege('anon', 'antojo', 'USAGE') OR has_schema_privilege('service_role', 'antojo', 'USAGE') THEN
    RAISE EXCEPTION 'antojo: anon o service_role entran al esquema';
  END IF;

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

SELECT plataforma.exponer_esquema('antojo');
NOTIFY pgrst, 'reload schema';
