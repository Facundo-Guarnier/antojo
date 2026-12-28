-- Quién lee y quién escribe en cada tabla de `antojo`, con el rol y los claims que llegan por la API.
--
-- Corre con tests/integracion/esquema.integracion.test.ts. Personas inventadas, sin datos que queden: termina en ROLLBACK.
-- Cada sentencia prohibida se prueba también con la dueña (control): si a ella tampoco le anda, la prueba no prueba nada.
\set ON_ERROR_STOP on
\pset tuples_only on
\pset format unaligned
BEGIN;

CREATE TEMP TABLE resultados (n SERIAL, bien BOOLEAN, caso TEXT);

CREATE FUNCTION pg_temp.id_de(p_quien TEXT, p_cosa TEXT) RETURNS UUID LANGUAGE sql IMMUTABLE AS
  $$ SELECT md5('prueba-antojo:' || p_quien || ':' || p_cosa)::uuid $$;

CREATE FUNCTION pg_temp.espera(p_caso TEXT, p_obtenido TEXT, p_esperado TEXT) RETURNS VOID LANGUAGE sql AS $$
  INSERT INTO resultados (bien, caso)
  VALUES (p_obtenido IS NOT DISTINCT FROM p_esperado,
    p_caso || CASE WHEN p_obtenido IS NOT DISTINCT FROM p_esperado THEN '' ELSE format(' (esperaba %s, dio %s)', p_esperado, p_obtenido) END)
$$;

-- Con la forma de una clave cifrada; no lo es.
CREATE FUNCTION pg_temp.cifrada() RETURNS TEXT LANGUAGE sql IMMUTABLE AS $$ SELECT 'v1.' || repeat('A', 16) || '.' || repeat('B', 40) $$;

-- Corre una sentencia como esa persona. Devuelve cuántas filas tocó o leyó, o el código del error.
CREATE FUNCTION pg_temp.como(p_quien TEXT, p_sql TEXT, p_aal TEXT DEFAULT 'aal1', p_rol TEXT DEFAULT 'authenticated')
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE v_n INT; v_r TEXT;
BEGIN
  PERFORM set_config('request.jwt.claims', CASE WHEN p_rol = 'anon' THEN '{"role":"anon"}'
    ELSE json_build_object('sub', pg_temp.id_de(p_quien, 'cuenta'), 'role', p_rol, 'aal', p_aal)::text END, true);
  EXECUTE format('SET LOCAL ROLE %I', p_rol);
  BEGIN
    EXECUTE p_sql;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_r := v_n::text;
  EXCEPTION WHEN OTHERS THEN
    v_r := SQLSTATE || CASE WHEN SQLERRM ~ '^[a-z_]+$' THEN ' ' || SQLERRM ELSE '' END;
  END;
  RESET ROLE;
  RETURN v_r;
END $$;

-- ── Personas ─────────────────────────────────────────────────────────────────
-- ana y beto: con acceso y sin 2FA. caro: con TOTP. dani: tuvo acceso y se lo revocaron. eva: con acceso, sin consentir.

INSERT INTO auth.users (id, email)
SELECT pg_temp.id_de(q, 'cuenta'), q || '@prueba-antojo.invalid' FROM unnest(ARRAY['ana', 'beto', 'caro', 'dani', 'eva']) q;
INSERT INTO plataforma.app_access (user_id, app, nota, revoked_at)
SELECT pg_temp.id_de(q, 'cuenta'), 'antojo', 'prueba', CASE WHEN q = 'dani' THEN now() END
FROM unnest(ARRAY['ana', 'beto', 'caro', 'dani', 'eva']) q;
INSERT INTO auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret)
VALUES (gen_random_uuid(), pg_temp.id_de('caro', 'cuenta'), 'prueba', 'totp', 'verified', now(), now(), 'x');

INSERT INTO antojo.alimentos (id, dueno, nombre, estado, kcal, origen, origen_codigo)
VALUES (pg_temp.id_de('catalogo', 'alimento'), NULL, 'Prueba de catálogo', 'listo', 100, 'manual', 'prueba-antojo');
INSERT INTO antojo.porciones (id, alimento_id, nombre, gramos)
VALUES (pg_temp.id_de('catalogo', 'porcion'), pg_temp.id_de('catalogo', 'alimento'), 'unidad', 50);

DO $$
DECLARE q TEXT; u UUID;
BEGIN
  FOREACH q IN ARRAY ARRAY['ana', 'beto', 'caro', 'dani', 'eva'] LOOP
    u := pg_temp.id_de(q, 'cuenta');
    INSERT INTO antojo.alimentos (id, dueno, nombre, estado, kcal) VALUES (pg_temp.id_de(q, 'alimento'), u, 'Alimento de ' || q, 'listo', 200);
    INSERT INTO antojo.porciones (id, alimento_id, nombre, gramos) VALUES (pg_temp.id_de(q, 'porcion'), pg_temp.id_de(q, 'alimento'), 'unidad', 80);
    INSERT INTO antojo.comidas (id, dueno, nombre) VALUES (pg_temp.id_de(q, 'comida'), u, 'Comida de ' || q);
    INSERT INTO antojo.ingredientes (id, dueno, comida_id, alimento_id, porcion_id, gramos)
      VALUES (pg_temp.id_de(q, 'ingrediente'), u, pg_temp.id_de(q, 'comida'), pg_temp.id_de(q, 'alimento'), pg_temp.id_de(q, 'porcion'), 80);
    INSERT INTO antojo.registros (id, dueno, comido_en, zona, momento, nombre, tipo)
      VALUES (pg_temp.id_de(q, 'registro'), u, '2026-01-10 15:00Z', 'America/Argentina/Buenos_Aires', 'almuerzo', 'Registro de ' || q, 'detallado');
    INSERT INTO antojo.registro_items (dueno, registro_id, alimento_id, nombre, gramos, kcal)
      VALUES (u, pg_temp.id_de(q, 'registro'), pg_temp.id_de(q, 'alimento'), 'Item de ' || q, 80, 160);
    INSERT INTO antojo.dias (dueno, dia, completo) VALUES (u, '2026-01-10', true);
    INSERT INTO antojo.sensaciones (dueno, dia, grupo, valor) VALUES (u, '2026-01-10', 'energia', 3);
    INSERT INTO antojo.objetivos (dueno, vigente_desde, kcal) VALUES (u, '2026-01-01', 2000);
    INSERT INTO antojo.eventos (id, dueno, dia, tipo) VALUES (pg_temp.id_de(q, 'evento'), u, '2026-01-10', 'cita');
    INSERT INTO antojo.plan (id, dueno, dia, momento, nombre) VALUES (pg_temp.id_de(q, 'plan'), u, '2026-01-10', 'cena', 'Plan de ' || q);
    INSERT INTO antojo.claves_ia (dueno, proveedor, cifrada, pista) VALUES (u, 'claude', pg_temp.cifrada(), 'abcd');
    INSERT INTO antojo.modelos_ia (id, dueno, proveedor, modelo, predeterminado) VALUES (pg_temp.id_de(q, 'modelo'), u, 'claude', 'modelo-de-prueba', true);
    IF q <> 'eva' THEN INSERT INTO antojo.preferencias (dueno, consentimiento_version) VALUES (u, antojo.consentimiento_version_vigente()); END IF;
  END LOOP;
END $$;

-- Una escritura válida por tabla, a nombre de %1$s (a quién se le atribuye). `tocar` usa la columna que se puede cambiar.
CREATE TEMP TABLE sentencias (tabla TEXT, insertar TEXT, tocar TEXT);
INSERT INTO sentencias VALUES
  ('alimentos', $q$INSERT INTO antojo.alimentos (dueno, nombre, estado) VALUES (pg_temp.id_de('%1$s','cuenta'), 'Nuevo', 'listo')$q$, 'nombre = nombre'),
  ('porciones', $q$INSERT INTO antojo.porciones (alimento_id, nombre, gramos) VALUES (pg_temp.id_de('%1$s','alimento'), 'taza', 200)$q$, 'nombre = nombre'),
  ('comidas', $q$INSERT INTO antojo.comidas (dueno, nombre) VALUES (pg_temp.id_de('%1$s','cuenta'), 'Nueva')$q$, 'nombre = nombre'),
  ('ingredientes', $q$INSERT INTO antojo.ingredientes (dueno, comida_id, alimento_id, gramos) VALUES (pg_temp.id_de('%1$s','cuenta'), pg_temp.id_de('%1$s','comida'), pg_temp.id_de('catalogo','alimento'), 10)$q$, 'gramos = gramos'),
  ('registros', $q$INSERT INTO antojo.registros (id, dueno, comido_en, zona, momento, nombre, tipo) VALUES (gen_random_uuid(), pg_temp.id_de('%1$s','cuenta'), now(), 'UTC', 'cena', 'Nuevo', 'estimacion')$q$, 'nombre = nombre'),
  ('registro_items', $q$INSERT INTO antojo.registro_items (dueno, registro_id, nombre) VALUES (pg_temp.id_de('%1$s','cuenta'), pg_temp.id_de('%1$s','registro'), 'Nuevo')$q$, 'nombre = nombre'),
  ('dias', $q$INSERT INTO antojo.dias (dueno, dia) VALUES (pg_temp.id_de('%1$s','cuenta'), '2026-02-01')$q$, 'completo = completo'),
  ('sensaciones', $q$INSERT INTO antojo.sensaciones (dueno, dia, grupo, valor) VALUES (pg_temp.id_de('%1$s','cuenta'), '2026-02-01', 'deseo', 4)$q$, 'valor = valor'),
  ('objetivos', $q$INSERT INTO antojo.objetivos (dueno, vigente_desde) VALUES (pg_temp.id_de('%1$s','cuenta'), '2026-02-01')$q$, 'kcal = kcal'),
  ('eventos', $q$INSERT INTO antojo.eventos (dueno, dia, tipo) VALUES (pg_temp.id_de('%1$s','cuenta'), '2026-02-01', 'intimo')$q$, 'salio = salio'),
  ('plan', $q$INSERT INTO antojo.plan (dueno, dia, momento, nombre) VALUES (pg_temp.id_de('%1$s','cuenta'), '2026-02-01', 'cena', 'Nuevo')$q$, 'nombre = nombre'),
  ('claves_ia', $q$INSERT INTO antojo.claves_ia (dueno, proveedor, cifrada, pista) VALUES (pg_temp.id_de('%1$s','cuenta'), 'gemini', pg_temp.cifrada(), 'wxyz')$q$, 'pista = pista'),
  ('modelos_ia', $q$INSERT INTO antojo.modelos_ia (dueno, proveedor, modelo) VALUES (pg_temp.id_de('%1$s','cuenta'), 'gemini', 'modelo-nuevo')$q$, 'nombre = nombre'),
  ('preferencias', $q$INSERT INTO antojo.preferencias (dueno) VALUES (pg_temp.id_de('%1$s','cuenta'))$q$, 'ocultar_numeros = ocultar_numeros');

SELECT pg_temp.espera('la prueba cubre todas las tablas del esquema',
  (SELECT string_agg(tabla, ',' ORDER BY tabla COLLATE "C") FROM sentencias),
  (SELECT string_agg(tablename, ',' ORDER BY tablename COLLATE "C") FROM pg_tables WHERE schemaname = 'antojo'));

-- ── Tabla por tabla ──────────────────────────────────────────────────────────

DO $$
DECLARE
  s RECORD;
  v_ajenas TEXT;  -- filtro: las filas de ana, contadas sin RLS para comparar
  v_borrar TEXT;
  v_tocar TEXT;
  v_sin_update CONSTANT TEXT[] := ARRAY['ingredientes', 'registro_items'];
BEGIN
  FOR s IN SELECT * FROM sentencias LOOP
    v_ajenas := CASE
      WHEN s.tabla = 'porciones' THEN format('alimento_id = %L', pg_temp.id_de('ana', 'alimento'))
      ELSE format('dueno = %L', pg_temp.id_de('ana', 'cuenta')) END;
    v_tocar := format('UPDATE antojo.%I SET %s WHERE %s', s.tabla, s.tocar, v_ajenas);
    v_borrar := format('DELETE FROM antojo.%I WHERE %s', s.tabla, v_ajenas);

    -- Control: la dueña lee y escribe lo suyo sin tener 2FA.
    PERFORM pg_temp.espera(s.tabla || ': la dueña lee lo suyo', pg_temp.como('ana', format('SELECT 1 FROM antojo.%I WHERE %s', s.tabla, v_ajenas)), '1');
    PERFORM pg_temp.espera(s.tabla || ': la dueña modifica lo suyo', pg_temp.como('ana', v_tocar), CASE WHEN s.tabla = ANY (v_sin_update) THEN '42501' ELSE '1' END);
    IF s.tabla <> 'preferencias' THEN
      PERFORM pg_temp.espera(s.tabla || ': la dueña agrega', pg_temp.como('ana', format(s.insertar, 'ana')), '1');
    END IF;

    PERFORM pg_temp.espera(s.tabla || ': otra persona no lee lo de ana', pg_temp.como('beto', format('SELECT 1 FROM antojo.%I WHERE %s', s.tabla, v_ajenas)), '0');
    PERFORM pg_temp.espera(s.tabla || ': otra persona no escribe a nombre de ana', pg_temp.como('beto', format(s.insertar, 'ana')), '42501');
    PERFORM pg_temp.espera(s.tabla || ': otra persona no modifica lo de ana', pg_temp.como('beto', v_tocar), CASE WHEN s.tabla = ANY (v_sin_update) THEN '42501' ELSE '0' END);
    PERFORM pg_temp.espera(s.tabla || ': otra persona no borra lo de ana', pg_temp.como('beto', v_borrar), CASE WHEN s.tabla = 'registro_items' THEN '42501' ELSE '0' END);

    PERFORM pg_temp.espera(s.tabla || ': sin acceso no lee nada, ni lo suyo ni el catálogo', pg_temp.como('dani', format('SELECT 1 FROM antojo.%I', s.tabla), 'aal2'), '0');
    PERFORM pg_temp.espera(s.tabla || ': sin acceso no escribe', pg_temp.como('dani', format(s.insertar, 'dani'), 'aal2'), '42501');
    PERFORM pg_temp.espera(s.tabla || ': sin acceso no modifica', pg_temp.como('dani', format('UPDATE antojo.%I SET %s WHERE true', s.tabla, s.tocar), 'aal2'), CASE WHEN s.tabla = ANY (v_sin_update) THEN '42501' ELSE '0' END);
    PERFORM pg_temp.espera(s.tabla || ': sin acceso no borra', pg_temp.como('dani', format('DELETE FROM antojo.%I WHERE true', s.tabla), 'aal2'), CASE WHEN s.tabla = 'registro_items' THEN '42501' ELSE '0' END);

    PERFORM pg_temp.espera(s.tabla || ': con TOTP y sesión aal1 no lee nada', pg_temp.como('caro', format('SELECT 1 FROM antojo.%I', s.tabla)), '0');
    PERFORM pg_temp.espera(s.tabla || ': con TOTP y sesión aal1 no escribe', pg_temp.como('caro', format(s.insertar, 'caro')), '42501');
    PERFORM pg_temp.espera(s.tabla || ': con TOTP y sesión aal1 no modifica', pg_temp.como('caro', format('UPDATE antojo.%I SET %s WHERE true', s.tabla, s.tocar)), CASE WHEN s.tabla = ANY (v_sin_update) THEN '42501' ELSE '0' END);
    PERFORM pg_temp.espera(s.tabla || ': con TOTP y sesión aal1 no borra', pg_temp.como('caro', format('DELETE FROM antojo.%I WHERE true', s.tabla)), CASE WHEN s.tabla = 'registro_items' THEN '42501' ELSE '0' END);
    IF s.tabla <> 'preferencias' THEN
      PERFORM pg_temp.espera(s.tabla || ': con TOTP y sesión aal2 escribe', pg_temp.como('caro', format(s.insertar, 'caro'), 'aal2'), '1');
    END IF;

    PERFORM pg_temp.espera(s.tabla || ': sin sesión no lee', pg_temp.como('', format('SELECT 1 FROM antojo.%I', s.tabla), NULL, 'anon'), '42501');
    PERFORM pg_temp.espera(s.tabla || ': sin sesión no escribe', pg_temp.como('', format(s.insertar, 'ana'), NULL, 'anon'), '42501');
    PERFORM pg_temp.espera(s.tabla || ': service_role no lee', pg_temp.como('', format('SELECT 1 FROM antojo.%I', s.tabla), NULL, 'service_role'), '42501');

    IF s.tabla <> 'preferencias' THEN
      PERFORM pg_temp.espera(s.tabla || ': sin consentimiento no escribe', pg_temp.como('eva', format(s.insertar, 'eva')), '42501');
      PERFORM pg_temp.espera(s.tabla || ': sin consentimiento no modifica', pg_temp.como('eva', format('UPDATE antojo.%I SET %s WHERE true', s.tabla, s.tocar)), '42501');
    END IF;
  END LOOP;
END $$;

-- ── Catálogo ─────────────────────────────────────────────────────────────────

DO $$
DECLARE c UUID := pg_temp.id_de('catalogo', 'alimento');
BEGIN
  PERFORM pg_temp.espera('catálogo: se lee', pg_temp.como('ana', format('SELECT 1 FROM antojo.alimentos WHERE id = %L', c)), '1');
  PERFORM pg_temp.espera('catálogo: sus porciones se leen', pg_temp.como('ana', format('SELECT 1 FROM antojo.porciones WHERE alimento_id = %L', c)), '1');
  PERFORM pg_temp.espera('catálogo: no se crea', pg_temp.como('ana', $q$INSERT INTO antojo.alimentos (dueno, nombre, estado) VALUES (NULL, 'Colado', 'listo')$q$), '42501');
  PERFORM pg_temp.espera('catálogo: no se edita', pg_temp.como('ana', format('UPDATE antojo.alimentos SET kcal = 1 WHERE id = %L', c)), '0');
  PERFORM pg_temp.espera('catálogo: no se borra', pg_temp.como('ana', format('DELETE FROM antojo.alimentos WHERE id = %L', c)), '0');
  PERFORM pg_temp.espera('catálogo: un alimento propio no se pasa al catálogo', pg_temp.como('ana', format('UPDATE antojo.alimentos SET dueno = NULL WHERE id = %L', pg_temp.id_de('ana', 'alimento'))), '42501');
  PERFORM pg_temp.espera('catálogo: no se le agregan porciones', pg_temp.como('ana', format($q$INSERT INTO antojo.porciones (alimento_id, nombre, gramos) VALUES (%L, 'x', 1)$q$, c)), '42501');
  PERFORM pg_temp.espera('catálogo: no se editan sus porciones', pg_temp.como('ana', format('UPDATE antojo.porciones SET gramos = 1 WHERE alimento_id = %L', c)), '0');
  PERFORM pg_temp.espera('catálogo: no se borran sus porciones', pg_temp.como('ana', format('DELETE FROM antojo.porciones WHERE alimento_id = %L', c)), '0');
END $$;

-- ── Referencias a lo ajeno ───────────────────────────────────────────────────

DO $$
DECLARE
  a_ali UUID := pg_temp.id_de('ana', 'alimento');
  b_ali UUID := pg_temp.id_de('beto', 'alimento');
  b_com UUID := pg_temp.id_de('beto', 'comida');
  a_com UUID := pg_temp.id_de('ana', 'comida');
  b_reg UUID := pg_temp.id_de('beto', 'registro');
BEGIN
  PERFORM pg_temp.espera('ingredientes: no acepta un alimento ajeno', pg_temp.como('beto', format('INSERT INTO antojo.ingredientes (comida_id, alimento_id, gramos) VALUES (%L, %L, 10)', b_com, a_ali)), '42501');
  PERFORM pg_temp.espera('ingredientes: control, acepta uno propio', pg_temp.como('beto', format('INSERT INTO antojo.ingredientes (comida_id, alimento_id, gramos) VALUES (%L, %L, 10)', b_com, b_ali)), '1');
  PERFORM pg_temp.espera('ingredientes: no acepta la porción de otro alimento', pg_temp.como('beto', format('INSERT INTO antojo.ingredientes (comida_id, alimento_id, porcion_id, gramos) VALUES (%L, %L, %L, 10)', b_com, b_ali, pg_temp.id_de('ana', 'porcion'))), '23503');
  PERFORM pg_temp.espera('ingredientes: no se agregan a una comida ajena', pg_temp.como('beto', format('INSERT INTO antojo.ingredientes (comida_id, alimento_id, gramos) VALUES (%L, %L, 10)', a_com, b_ali)), '42501');
  PERFORM pg_temp.espera('registro_items: no se agregan a un registro ajeno', pg_temp.como('beto', format($q$INSERT INTO antojo.registro_items (registro_id, nombre) VALUES (%L, 'x')$q$, pg_temp.id_de('ana', 'registro'))), '42501');
  PERFORM pg_temp.espera('registro_items: no acepta un alimento ajeno', pg_temp.como('beto', format($q$INSERT INTO antojo.registro_items (registro_id, alimento_id, nombre, gramos) VALUES (%L, %L, 'x', 10)$q$, b_reg, a_ali)), '42501');
  PERFORM pg_temp.espera('registro_items: control, acepta uno propio', pg_temp.como('beto', format($q$INSERT INTO antojo.registro_items (registro_id, alimento_id, nombre, gramos) VALUES (%L, %L, 'x', 10)$q$, b_reg, b_ali)), '1');
  PERFORM pg_temp.espera('registros: no se atan a una comida ajena', pg_temp.como('beto', format('UPDATE antojo.registros SET comida_id = %L WHERE id = %L', a_com, b_reg)), '42501');
  PERFORM pg_temp.espera('registros: control, se atan a una propia', pg_temp.como('beto', format('UPDATE antojo.registros SET comida_id = %L WHERE id = %L', b_com, b_reg)), '1');
  PERFORM pg_temp.espera('registros: no se atan a un plan ajeno', pg_temp.como('beto', format('UPDATE antojo.registros SET plan_id = %L WHERE id = %L', pg_temp.id_de('ana', 'plan'), b_reg)), '42501');
  PERFORM pg_temp.espera('registros: control, se atan a un plan propio', pg_temp.como('beto', format('UPDATE antojo.registros SET plan_id = %L WHERE id = %L', pg_temp.id_de('beto', 'plan'), b_reg)), '1');
  PERFORM pg_temp.espera('plan: no se ata a una comida ajena', pg_temp.como('beto', format('UPDATE antojo.plan SET comida_id = %L WHERE id = %L', a_com, pg_temp.id_de('beto', 'plan'))), '42501');
  PERFORM pg_temp.espera('plan: no se ata a un evento ajeno', pg_temp.como('beto', format('UPDATE antojo.plan SET evento_id = %L WHERE id = %L', pg_temp.id_de('ana', 'evento'), pg_temp.id_de('beto', 'plan'))), '42501');
  PERFORM pg_temp.espera('plan: control, se ata a lo propio', pg_temp.como('beto', format('UPDATE antojo.plan SET comida_id = %L, evento_id = %L WHERE id = %L', b_com, pg_temp.id_de('beto', 'evento'), pg_temp.id_de('beto', 'plan'))), '1');
  PERFORM pg_temp.espera('registrar_comida: rechaza un plan ajeno', pg_temp.como('beto', format('SELECT antojo.registrar_comida(%L)',
    jsonb_build_object('id', gen_random_uuid(), 'comido_en', now(), 'zona', 'UTC', 'momento', 'cena', 'nombre', 'x', 'tipo', 'estimacion', 'plan_id', pg_temp.id_de('ana', 'plan')))), '22023 plan_no_disponible');
  PERFORM pg_temp.espera('porciones: no se mudan a un alimento ajeno', pg_temp.como('beto', format('UPDATE antojo.porciones SET alimento_id = %L WHERE alimento_id = %L', a_ali, b_ali)), '42501');

  PERFORM pg_temp.espera('guardar_comida: rechaza un alimento ajeno', pg_temp.como('beto', format('SELECT antojo.guardar_comida(%L)',
    jsonb_build_object('nombre', 'x', 'ingredientes', jsonb_build_array(jsonb_build_object('alimento_id', a_ali, 'gramos', 10))))), '22023 alimento_no_disponible');
  PERFORM pg_temp.espera('guardar_comida: no pisa una comida ajena', pg_temp.como('beto', format('SELECT antojo.guardar_comida(%L)',
    jsonb_build_object('id', a_com, 'nombre', 'pisada', 'ingredientes', jsonb_build_array(jsonb_build_object('alimento_id', b_ali, 'gramos', 10))))), '22023 id_en_uso');
  PERFORM pg_temp.espera('guardar_comida: la comida ajena quedó igual', (SELECT nombre FROM antojo.comidas WHERE id = a_com), 'Comida de ana');
  PERFORM pg_temp.espera('registrar_comida: rechaza un alimento ajeno', pg_temp.como('beto', format('SELECT antojo.registrar_comida(%L)',
    jsonb_build_object('id', gen_random_uuid(), 'comido_en', now(), 'zona', 'UTC', 'momento', 'cena', 'nombre', 'x', 'tipo', 'detallado',
      'items', jsonb_build_array(jsonb_build_object('alimento_id', a_ali, 'gramos', 10))))), '22023 alimento_no_disponible');
  PERFORM pg_temp.espera('registrar_comida: rechaza una comida ajena', pg_temp.como('beto', format('SELECT antojo.registrar_comida(%L)',
    jsonb_build_object('id', gen_random_uuid(), 'comido_en', now(), 'zona', 'UTC', 'momento', 'cena', 'nombre', 'x', 'tipo', 'estimacion', 'comida_id', a_com))), '42501');
END $$;

-- ── Funciones ────────────────────────────────────────────────────────────────

DO $$
DECLARE
  f TEXT;
  v_id UUID := gen_random_uuid();
  v_registro TEXT := format('SELECT antojo.registrar_comida(%L)', jsonb_build_object('id', v_id, 'comido_en', now(), 'zona', 'UTC',
    'momento', 'cena', 'nombre', 'x', 'tipo', 'estimacion'));
  v_comida TEXT := format('SELECT antojo.guardar_comida(%L)', jsonb_build_object('nombre', 'x', 'ingredientes',
    jsonb_build_array(jsonb_build_object('alimento_id', pg_temp.id_de('catalogo', 'alimento'), 'gramos', 10))));
  v_reemplazo TEXT := format('SELECT antojo.reemplazar_registro(%L, %L)', ARRAY[v_id], jsonb_build_object('id', gen_random_uuid(),
    'comido_en', now(), 'zona', 'UTC', 'momento', 'cena', 'nombre', 'x', 'tipo', 'estimacion'));
  v_elegir TEXT := 'SELECT antojo.elegir_modelo_ia(%L)';
BEGIN
  FOREACH f IN ARRAY ARRAY[v_registro, v_comida, v_reemplazo, format(v_elegir, pg_temp.id_de('ana', 'modelo')), 'SELECT antojo.borrar_mis_datos()'] LOOP
    PERFORM pg_temp.espera('RPC sin sesión: ' || left(f, 32), pg_temp.como('', f, NULL, 'anon'), '42501');
    PERFORM pg_temp.espera('RPC sin acceso: ' || left(f, 32), pg_temp.como('dani', f, 'aal2'), '42501 sin_acceso');
    PERFORM pg_temp.espera('RPC con TOTP y sesión aal1: ' || left(f, 32), pg_temp.como('caro', f), '42501 sin_acceso');
  END LOOP;
  FOREACH f IN ARRAY ARRAY[v_registro, v_comida] LOOP
    PERFORM pg_temp.espera('RPC sin consentimiento: ' || left(f, 32), pg_temp.como('eva', f), '42501 sin_consentimiento');
    PERFORM pg_temp.espera('RPC, control sin 2FA: ' || left(f, 32), pg_temp.como('ana', f), '1');
    PERFORM pg_temp.espera('RPC, control con aal2: ' || left(f, 32), pg_temp.como('caro', replace(f, v_id::text, gen_random_uuid()::text), 'aal2'), '1');
  END LOOP;
  PERFORM pg_temp.espera('reemplazar_registro: sin consentimiento', pg_temp.como('eva', v_reemplazo), '42501 sin_consentimiento');
  PERFORM pg_temp.espera('reemplazar_registro: no toca el de otra persona', pg_temp.como('beto', v_reemplazo), '22023 no_existe');
  PERFORM pg_temp.espera('reemplazar_registro: control', pg_temp.como('ana', v_reemplazo), '1');
  PERFORM pg_temp.espera('elegir_modelo_ia: sin consentimiento', pg_temp.como('eva', format(v_elegir, pg_temp.id_de('eva', 'modelo'))), '42501 sin_consentimiento');
  PERFORM pg_temp.espera('elegir_modelo_ia: no elige el de otra persona', pg_temp.como('beto', format(v_elegir, pg_temp.id_de('ana', 'modelo'))), '22023 no_existe');
  PERFORM pg_temp.espera('elegir_modelo_ia: después del rechazo, cada una sigue con el suyo',
    (SELECT count(*)::text FROM antojo.modelos_ia WHERE predeterminado AND id IN (pg_temp.id_de('ana', 'modelo'), pg_temp.id_de('beto', 'modelo'))), '2');
  PERFORM pg_temp.espera('elegir_modelo_ia: control', pg_temp.como('ana', format(v_elegir, pg_temp.id_de('ana', 'modelo'))), '1');
  PERFORM pg_temp.espera('claves_ia: no se pasan a otra persona', pg_temp.como('ana', format('UPDATE antojo.claves_ia SET dueno = %L WHERE proveedor = %L', pg_temp.id_de('dani', 'cuenta'), 'gemini')), '42501');
  PERFORM pg_temp.espera('modelos_ia: no se pasan a otra persona', pg_temp.como('ana', format('UPDATE antojo.modelos_ia SET dueno = %L WHERE modelo = %L', pg_temp.id_de('dani', 'cuenta'), 'modelo-nuevo')), '42501');
  PERFORM pg_temp.espera('tengo_acceso: true con acceso', pg_temp.como('ana', 'SELECT 1 WHERE antojo.tengo_acceso()'), '1');
  PERFORM pg_temp.espera('tengo_acceso: false revocado', pg_temp.como('dani', 'SELECT 1 WHERE antojo.tengo_acceso()'), '0');
END $$;

-- ── Consentimiento ───────────────────────────────────────────────────────────

DO $$
DECLARE v_agregar TEXT := format((SELECT insertar FROM sentencias WHERE tabla = 'dias'), 'eva');
BEGIN
  PERFORM pg_temp.espera('consentimiento: guardar una preferencia no es consentir', pg_temp.como('eva', 'INSERT INTO antojo.preferencias (ocultar_numeros) VALUES (true)'), '1');
  PERFORM pg_temp.espera('consentimiento: sigue sin escribir', pg_temp.como('eva', v_agregar), '42501');
  PERFORM pg_temp.espera('consentimiento: una fecha sin versión no vale', pg_temp.como('eva', 'UPDATE antojo.preferencias SET consentimiento_en = now() WHERE true'), '1');
  PERFORM pg_temp.espera('consentimiento: la fecha sin versión no se guarda', (SELECT consentimiento_en::text FROM antojo.preferencias WHERE dueno = pg_temp.id_de('eva', 'cuenta')), NULL);
  PERFORM pg_temp.espera('consentimiento: la anterior ya no alcanza', pg_temp.como('eva', 'UPDATE antojo.preferencias SET consentimiento_version = 1 WHERE true'), '1');
  PERFORM pg_temp.espera('consentimiento: con la anterior no escribe', pg_temp.como('eva', v_agregar), '42501');
  PERFORM pg_temp.espera('consentimiento: otra versión no vale', pg_temp.como('eva', 'UPDATE antojo.preferencias SET consentimiento_version = 999 WHERE true'), '1');
  PERFORM pg_temp.espera('consentimiento: con otra versión no escribe', pg_temp.como('eva', v_agregar), '42501');
  PERFORM pg_temp.espera('consentimiento: se da con la versión vigente', pg_temp.como('eva', $q$UPDATE antojo.preferencias SET consentimiento_version = antojo.consentimiento_version_vigente(), consentimiento_en = '2001-01-01' WHERE true$q$), '1');
  PERFORM pg_temp.espera('consentimiento: la fecha la pone la base', (SELECT (consentimiento_en = now())::text FROM antojo.preferencias WHERE dueno = pg_temp.id_de('eva', 'cuenta')), 'true');
  PERFORM pg_temp.espera('consentimiento: ahora escribe', pg_temp.como('eva', v_agregar), '1');
  PERFORM pg_temp.espera('consentimiento: se retira', pg_temp.como('eva', 'UPDATE antojo.preferencias SET consentimiento_version = NULL WHERE true'), '1');
  PERFORM pg_temp.espera('consentimiento: retirado, no escribe', pg_temp.como('eva', replace(v_agregar, '2026-02-01', '2026-02-02')), '42501');
  PERFORM pg_temp.espera('consentimiento: retirado, puede borrar', pg_temp.como('eva', 'DELETE FROM antojo.dias WHERE true'), '2');
END $$;

-- La consulta de auditoría de guarnold-hub/docs/acceso-por-app.md, para este esquema.
SELECT pg_temp.espera('auditoría del hub: 0 policies de escritura sin has_app_access', count(*)::text, '0')
FROM pg_policies WHERE schemaname = 'antojo' AND cmd <> 'SELECT'
  AND coalesce(qual, '') || coalesce(with_check, '') !~ 'has_app_access';

SELECT CASE WHEN bien THEN 'ok' ELSE 'FALLA' END || ' · ' || caso FROM resultados ORDER BY n;
DO $$
DECLARE v_mal INT := (SELECT count(*) FROM resultados WHERE NOT bien); v_total INT := (SELECT count(*) FROM resultados);
BEGIN
  IF v_mal > 0 THEN RAISE EXCEPTION 'permisos: fallaron % de %', v_mal, v_total; END IF;
  RAISE NOTICE 'permisos: % comprobaciones, todas bien', v_total;
END $$;
ROLLBACK;
