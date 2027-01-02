-- Lo que hacen las funciones y los triggers de `antojo`: día lógico, registro idempotente, copia de nutrientes y borrado.
--
-- Corre con tests/integracion/esquema.integracion.test.ts. Personas inventadas, sin datos que queden: termina en ROLLBACK.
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

-- ana y beto: con acceso, sin 2FA y con el consentimiento dado.
INSERT INTO auth.users (id, email)
SELECT pg_temp.id_de(q, 'cuenta'), q || '@prueba-antojo.invalid' FROM unnest(ARRAY['ana', 'beto']) q;
INSERT INTO plataforma.app_access (user_id, app, nota) SELECT pg_temp.id_de(q, 'cuenta'), 'antojo', 'prueba' FROM unnest(ARRAY['ana', 'beto']) q;
INSERT INTO antojo.preferencias (dueno, consentimiento_version)
SELECT pg_temp.id_de(q, 'cuenta'), antojo.consentimiento_version_vigente() FROM unnest(ARRAY['ana', 'beto']) q;

-- El del catálogo no tiene dato de fibra ni de hierro, y tiene 0 g de grasas: son dos cosas distintas.
INSERT INTO antojo.alimentos (id, dueno, nombre, estado, kcal, proteinas_g, carbohidratos_g, grasas_g, sodio_mg, calcio_mg, origen, origen_codigo)
VALUES (pg_temp.id_de('catalogo', 'alimento'), NULL, 'Prueba de catálogo', 'listo', 130, 2.5, 28, 0, 1, 10, 'manual', 'prueba-antojo');
INSERT INTO antojo.alimentos (id, dueno, nombre, estado, kcal, hierro_mg)
SELECT pg_temp.id_de(q, 'alimento'), pg_temp.id_de(q, 'cuenta'), 'Alimento de ' || q, 'listo', 200, 3 FROM unnest(ARRAY['ana', 'beto']) q;
INSERT INTO antojo.porciones (id, alimento_id, nombre, gramos)
SELECT pg_temp.id_de(q, 'porcion'), pg_temp.id_de(q, 'alimento'), 'unidad', 80 FROM unnest(ARRAY['ana', 'beto']) q;

-- Llama a registrar_comida con un registro válido más los cambios de `p_cambios`.
CREATE FUNCTION pg_temp.registrar(p_quien TEXT, p_cual TEXT, p_cambios JSONB DEFAULT '{}') RETURNS TEXT LANGUAGE sql AS $$
  SELECT pg_temp.como(p_quien, format('SELECT antojo.registrar_comida(%L)', jsonb_build_object(
    'id', pg_temp.id_de('registro', p_cual), 'comido_en', '2026-03-10T15:00:00Z', 'zona', 'America/Argentina/Buenos_Aires',
    'momento', 'almuerzo', 'nombre', 'Prueba', 'tipo', 'detallado',
    'items', jsonb_build_array(jsonb_build_object('alimento_id', pg_temp.id_de('catalogo', 'alimento'), 'gramos', 150, 'cantidad', 1, 'porcion_nombre', 'plato'))
  ) || p_cambios))
$$;
CREATE FUNCTION pg_temp.registro(p_cual TEXT) RETURNS antojo.registros LANGUAGE sql AS
  $$ SELECT r FROM antojo.registros r WHERE r.id = pg_temp.id_de('registro', p_cual) $$;
CREATE FUNCTION pg_temp.item(p_cual TEXT) RETURNS antojo.registro_items LANGUAGE sql AS
  $$ SELECT i FROM antojo.registro_items i WHERE i.registro_id = pg_temp.id_de('registro', p_cual) ORDER BY orden LIMIT 1 $$;

-- ── Día lógico ───────────────────────────────────────────────────────────────

DO $$
BEGIN
  PERFORM pg_temp.espera('día: 03:59 se registra', pg_temp.registrar('ana', '0359', '{"comido_en": "2026-03-10T03:59:59-03:00"}'), '1');
  PERFORM pg_temp.espera('día: 03:59 es del anterior', (pg_temp.registro('0359')).dia::text, '2026-03-09');
  PERFORM pg_temp.espera('día: 04:00 se registra', pg_temp.registrar('ana', '0400', '{"comido_en": "2026-03-10T04:00:00-03:00"}'), '1');
  PERFORM pg_temp.espera('día: 04:00 es del mismo', (pg_temp.registro('0400')).dia::text, '2026-03-10');
  PERFORM pg_temp.espera('día: manda el reloj de la zona, no UTC', pg_temp.registrar('ana', 'tokio', '{"comido_en": "2026-03-10T18:59:00Z", "zona": "Asia/Tokyo"}'), '1');
  PERFORM pg_temp.espera('día: 03:59 en Tokio', (pg_temp.registro('tokio')).dia::text, '2026-03-10');
  -- Nueva York adelantó el reloj el 2026-03-08 a las 02:00: las 04:00 de verano son las 08:00 UTC.
  PERFORM pg_temp.espera('día: 04:00 con cambio de hora', antojo.dia_logico('2026-03-08T08:00:00Z', 'America/New_York')::text, '2026-03-08');
  PERFORM pg_temp.espera('día: 03:59 con cambio de hora', antojo.dia_logico('2026-03-08T07:59:00Z', 'America/New_York')::text, '2026-03-07');
  PERFORM pg_temp.espera('día: no se puede mandar otro', pg_temp.como('ana', format('UPDATE antojo.registros SET dia = %L WHERE id = %L', '2020-01-01', pg_temp.id_de('registro', '0400'))), '1');
  PERFORM pg_temp.espera('día: sigue el calculado', (pg_temp.registro('0400')).dia::text, '2026-03-10');
  PERFORM pg_temp.espera('día: se cambia la hora', pg_temp.como('ana', format('UPDATE antojo.registros SET comido_en = %L WHERE id = %L', '2026-03-10T03:00:00-03:00', pg_temp.id_de('registro', '0400'))), '1');
  PERFORM pg_temp.espera('día: se recalcula', (pg_temp.registro('0400')).dia::text, '2026-03-09');
  PERFORM pg_temp.espera('zona: una que no existe', pg_temp.registrar('ana', 'zona', '{"zona": "Foo/Bar"}'), '22023');
  PERFORM pg_temp.espera('zona: una regla POSIX no es un nombre', pg_temp.registrar('ana', 'zona', '{"zona": "Foo/Bar+3"}'), '23514');
END $$;

-- ── Copia de nutrientes ──────────────────────────────────────────────────────

DO $$
DECLARE v_item antojo.registro_items; a_ali UUID := pg_temp.id_de('ana', 'alimento');
BEGIN
  PERFORM pg_temp.espera('copia: se registra, aunque el cliente mande sus números', pg_temp.registrar('ana', 'copia', jsonb_build_object('kcal', 9999, 'items',
    jsonb_build_array(jsonb_build_object('alimento_id', pg_temp.id_de('catalogo', 'alimento'), 'gramos', 150, 'kcal', 9999, 'fibra_g', 9999, 'nombre', 'Otro')))), '1');
  v_item := pg_temp.item('copia');
  PERFORM pg_temp.espera('copia: las kcal salen de la tabla', (v_item.kcal = 195)::text, 'true');
  PERFORM pg_temp.espera('copia: proteínas', (v_item.proteinas_g = 3.75)::text, 'true');
  PERFORM pg_temp.espera('copia: el nombre también', v_item.nombre, 'Prueba de catálogo');
  PERFORM pg_temp.espera('copia: 0 sigue siendo 0', (v_item.grasas_g = 0)::text, 'true');
  PERFORM pg_temp.espera('copia: sin dato sigue sin dato (fibra)', v_item.fibra_g::text, NULL);
  PERFORM pg_temp.espera('copia: sin dato sigue sin dato (hierro)', v_item.hierro_mg::text, NULL);

  PERFORM pg_temp.espera('copia: con un alimento propio', pg_temp.registrar('ana', 'propio', jsonb_build_object('items',
    jsonb_build_array(jsonb_build_object('alimento_id', a_ali, 'gramos', 50)))), '1');
  PERFORM pg_temp.espera('copia: se edita el alimento', pg_temp.como('ana', format('UPDATE antojo.alimentos SET kcal = 1, hierro_mg = NULL, nombre = %L WHERE id = %L', 'Editado', a_ali)), '1');
  v_item := pg_temp.item('propio');
  PERFORM pg_temp.espera('copia: editar el alimento no cambia lo registrado', format('%s %s %s', v_item.nombre, trim_scale(v_item.kcal), trim_scale(v_item.hierro_mg)), 'Alimento de ana 100 1.5');
  PERFORM pg_temp.espera('copia: se borra el alimento', pg_temp.como('ana', format('DELETE FROM antojo.alimentos WHERE id = %L', a_ali)), '1');
  v_item := pg_temp.item('propio');
  PERFORM pg_temp.espera('copia: borrar el alimento no cambia lo registrado', format('%s %s %s', v_item.nombre, trim_scale(v_item.kcal), v_item.alimento_id IS NULL), 'Alimento de ana 100 t');
  INSERT INTO antojo.alimentos (id, dueno, nombre, estado, kcal) VALUES (a_ali, pg_temp.id_de('ana', 'cuenta'), 'Alimento de ana', 'listo', 200);

  PERFORM pg_temp.espera('estimación: sin kcal', pg_temp.registrar('ana', 'estimada', '{"tipo": "estimacion", "tamano": "grande", "nombre": "Afuera"}'), '1');
  v_item := pg_temp.item('estimada');
  PERFORM pg_temp.espera('estimación: un item sin gramos ni kcal', format('%s [%s] [%s]', v_item.nombre, v_item.gramos, v_item.kcal), 'Afuera [] []');
  PERFORM pg_temp.espera('estimación: con kcal', pg_temp.registrar('ana', 'estimada2', '{"tipo": "estimacion", "kcal": 700}'), '1');
  v_item := pg_temp.item('estimada2');
  PERFORM pg_temp.espera('estimación: guarda solo las kcal', format('[%s] [%s]', v_item.kcal, v_item.proteinas_g), '[700] []');
  PERFORM pg_temp.espera('valores: kcal negativas', pg_temp.registrar('ana', 'mala', '{"tipo": "estimacion", "kcal": -1}'), '23514');
  PERFORM pg_temp.espera('valores: sinónimos sin fin', pg_temp.como('ana', $q$INSERT INTO antojo.alimentos (nombre, estado, sinonimos) VALUES ('x', 'listo', ARRAY[repeat('x', 2001)])$q$), '23514');
  PERFORM pg_temp.espera('valores: NaN', pg_temp.registrar('ana', 'mala', '{"tipo": "estimacion", "kcal": "NaN"}'), '23514');
END $$;

-- ── Atómica e idempotente ────────────────────────────────────────────────────

DO $$
DECLARE v_id UUID := pg_temp.id_de('registro', 'repetido');
BEGIN
  PERFORM pg_temp.espera('repetir: la primera vez', pg_temp.registrar('ana', 'repetido'), '1');
  PERFORM pg_temp.espera('repetir: la segunda no falla', pg_temp.registrar('ana', 'repetido', '{"nombre": "Otro"}'), '1');
  PERFORM pg_temp.espera('repetir: hay un registro, un item y el nombre original', format('%s %s %s', (SELECT count(*) FROM antojo.registros WHERE id = v_id),
    (SELECT count(*) FROM antojo.registro_items WHERE registro_id = v_id), (pg_temp.registro('repetido')).nombre), '1 1 Prueba');
  PERFORM pg_temp.espera('repetir: otra persona con el mismo id', pg_temp.registrar('beto', 'repetido', '{"nombre": "Pisado"}'), '22023 id_en_uso');
  PERFORM pg_temp.espera('repetir: el de ana quedó igual', format('%s %s %s', (pg_temp.registro('repetido')).nombre, (pg_temp.registro('repetido')).dueno = pg_temp.id_de('ana', 'cuenta'),
    (SELECT count(*) FROM antojo.registro_items WHERE registro_id = v_id)), 'Prueba t 1');

  PERFORM pg_temp.espera('atómica: el segundo item no existe', pg_temp.registrar('ana', 'a medias', jsonb_build_object('items', jsonb_build_array(
    jsonb_build_object('alimento_id', pg_temp.id_de('catalogo', 'alimento'), 'gramos', 10), jsonb_build_object('alimento_id', gen_random_uuid(), 'gramos', 10)))), '22023 alimento_no_disponible');
  PERFORM pg_temp.espera('atómica: no quedó nada', (SELECT count(*)::text FROM antojo.registros WHERE id = pg_temp.id_de('registro', 'a medias')), '0');
  PERFORM pg_temp.espera('entrada: sin items', pg_temp.registrar('ana', 'a medias', '{"items": []}'), '22023 items_invalidos');
  PERFORM pg_temp.espera('entrada: sin gramos', pg_temp.registrar('ana', 'a medias', jsonb_build_object('items', jsonb_build_array(jsonb_build_object('alimento_id', pg_temp.id_de('catalogo', 'alimento'))))), '23514');
  PERFORM pg_temp.espera('entrada: sin id', pg_temp.registrar('ana', 'a medias', '{"id": null}'), '22023 falta_id');
END $$;

-- ── Reemplazar un registro ───────────────────────────────────────────────────

CREATE FUNCTION pg_temp.reemplazar(p_quien TEXT, p_viejos TEXT[], p_nuevo TEXT, p_nombre TEXT, p_cambios JSONB DEFAULT '{}') RETURNS TEXT LANGUAGE sql AS $$
  SELECT pg_temp.como(p_quien, format('SELECT antojo.reemplazar_registro(%L, %L)',
    (SELECT array_agg(pg_temp.id_de('registro', v)) FROM unnest(p_viejos) v), jsonb_build_object(
    'id', pg_temp.id_de('registro', p_nuevo), 'comido_en', '2026-03-10T15:00:00Z', 'zona', 'America/Argentina/Buenos_Aires',
    'momento', 'almuerzo', 'nombre', p_nombre, 'tipo', 'estimacion') || p_cambios))
$$;
-- Los nombres de los que hay entre estos, con el de su ítem.
CREATE FUNCTION pg_temp.quedan(VARIADIC p_cuales TEXT[]) RETURNS TEXT LANGUAGE sql AS $$
  SELECT string_agg(r.nombre || '/' || i.nombre, ',' ORDER BY r.nombre) FROM antojo.registros r
  JOIN antojo.registro_items i ON i.registro_id = r.id WHERE r.id IN (SELECT pg_temp.id_de('registro', c) FROM unnest(p_cuales) c)
$$;

DO $$
DECLARE v_sin_alimento JSONB := jsonb_build_object('tipo', 'detallado', 'items', jsonb_build_array(jsonb_build_object('alimento_id', gen_random_uuid(), 'gramos', 1)));
BEGIN
  PERFORM pg_temp.espera('reemplazar: el original', pg_temp.registrar('ana', 'r0', '{"tipo": "estimacion", "nombre": "R0"}'), '1');
  PERFORM pg_temp.espera('reemplazar: si el nuevo no sirve, falla', pg_temp.reemplazar('ana', '{r0}', 'r1', 'R1', v_sin_alimento), '22023 alimento_no_disponible');
  PERFORM pg_temp.espera('reemplazar: y el original sigue', pg_temp.quedan('r0', 'r1'), 'R0/R0');
  PERFORM pg_temp.espera('reemplazar: anda', pg_temp.reemplazar('ana', '{r0}', 'r1', 'R1'), '1');
  PERFORM pg_temp.espera('reemplazar: queda uno solo, con el nombre nuevo también en su ítem', pg_temp.quedan('r0', 'r1'), 'R1/R1');
  PERFORM pg_temp.espera('reemplazar: el reintento no falla', pg_temp.reemplazar('ana', '{r0}', 'r1', 'Otro'), '1');
  PERFORM pg_temp.espera('reemplazar: ni duplica ni pisa', pg_temp.quedan('r0', 'r1'), 'R1/R1');
  PERFORM pg_temp.espera('reemplazar: si se perdió la respuesta y se cambió algo más', pg_temp.reemplazar('ana', '{r0,r1}', 'r2', 'R2'), '1');
  PERFORM pg_temp.espera('reemplazar: no queda huérfano el del primer intento', pg_temp.quedan('r0', 'r1', 'r2'), 'R2/R2');
  PERFORM pg_temp.espera('reemplazar: uno que ya no está no revive', pg_temp.reemplazar('ana', '{r0}', 'r3', 'R3'), '22023 no_existe');
  PERFORM pg_temp.espera('reemplazar: con el mismo id no', pg_temp.reemplazar('ana', '{r2}', 'r2', 'R3'), '22023 id_en_uso');
  PERFORM pg_temp.espera('reemplazar: con el id de otra comida no', pg_temp.reemplazar('ana', '{r2}', 'repetido', 'R3'), '22023 id_en_uso');
  PERFORM pg_temp.espera('reemplazar: el de otra persona no existe', pg_temp.reemplazar('beto', '{r2}', 'r3', 'R3'), '22023 no_existe');
  PERFORM pg_temp.espera('reemplazar: nada de eso tocó el que estaba', pg_temp.quedan('r0', 'r1', 'r2', 'r3', 'repetido'), 'Prueba/Prueba de catálogo,R2/R2');
END $$;

-- ── Comidas habituales ───────────────────────────────────────────────────────

CREATE FUNCTION pg_temp.guardar(p_quien TEXT, p_nombre TEXT, p_ingredientes JSONB) RETURNS TEXT LANGUAGE sql AS $$
  SELECT pg_temp.como(p_quien, format('SELECT antojo.guardar_comida(%L)',
    jsonb_build_object('id', pg_temp.id_de(p_quien, 'comida'), 'nombre', p_nombre, 'momento', 'cena', 'ingredientes', p_ingredientes)))
$$;
CREATE FUNCTION pg_temp.comida(p_quien TEXT) RETURNS TEXT LANGUAGE sql AS $$
  SELECT c.nombre || ': ' || (SELECT string_agg(trim_scale(i.gramos)::text, ',' ORDER BY i.orden) FROM antojo.ingredientes i WHERE i.comida_id = c.id)
  FROM antojo.comidas c WHERE c.id = pg_temp.id_de(p_quien, 'comida')
$$;

DO $$
DECLARE
  q TEXT;
  v_del_catalogo JSONB := jsonb_build_object('alimento_id', pg_temp.id_de('catalogo', 'alimento'), 'gramos', 100);
  v_propio JSONB;
BEGIN
  FOREACH q IN ARRAY ARRAY['ana', 'beto'] LOOP
    v_propio := jsonb_build_object('alimento_id', pg_temp.id_de(q, 'alimento'), 'gramos', 80);
    PERFORM pg_temp.espera('comida: se crea', pg_temp.guardar(q, 'Primera', jsonb_build_array(v_del_catalogo, v_propio)), '1');
    PERFORM pg_temp.espera('comida: con sus ingredientes en orden', pg_temp.comida(q), 'Primera: 100,80');
  END LOOP;
  v_propio := jsonb_build_object('alimento_id', pg_temp.id_de('ana', 'alimento'), 'gramos', 60);
  PERFORM pg_temp.espera('comida: se reemplaza', pg_temp.guardar('ana', 'Segunda', jsonb_build_array(v_propio)), '1');
  PERFORM pg_temp.espera('comida: no suma los ingredientes viejos', pg_temp.comida('ana'), 'Segunda: 60');
  PERFORM pg_temp.espera('comida: un reemplazo que falla', pg_temp.guardar('ana', 'Tercera', jsonb_build_array(v_propio, jsonb_build_object('alimento_id', gen_random_uuid(), 'gramos', 1))), '22023 alimento_no_disponible');
  PERFORM pg_temp.espera('comida: queda como estaba', pg_temp.comida('ana'), 'Segunda: 60');
  PERFORM pg_temp.espera('comida: con una porción que ya no existe se guarda igual', pg_temp.guardar('ana', 'Segunda', jsonb_build_array(v_propio || jsonb_build_object('porcion_id', gen_random_uuid()))), '1');
  PERFORM pg_temp.espera('comida: conserva los gramos', pg_temp.comida('ana'), 'Segunda: 60');
  INSERT INTO antojo.porciones (id, alimento_id, nombre, gramos) VALUES (pg_temp.id_de('ana', 'porcion'), pg_temp.id_de('ana', 'alimento'), 'unidad', 60);
  PERFORM pg_temp.espera('comida: con su porción', pg_temp.guardar('ana', 'Segunda', jsonb_build_array(v_propio || jsonb_build_object('porcion_id', pg_temp.id_de('ana', 'porcion')))), '1');
  PERFORM pg_temp.espera('comida: la porción que existe queda', (SELECT string_agg(i.porcion_id::text, ',') FROM antojo.ingredientes i WHERE i.comida_id = pg_temp.id_de('ana', 'comida')), pg_temp.id_de('ana', 'porcion')::text);
  PERFORM pg_temp.espera('comida: su alimento no se puede borrar', pg_temp.como('ana', format('DELETE FROM antojo.alimentos WHERE id = %L', pg_temp.id_de('ana', 'alimento'))), '23503');

  PERFORM pg_temp.espera('comida: se registra', pg_temp.registrar('beto', 'habitual', jsonb_build_object('comida_id', pg_temp.id_de('beto', 'comida'))), '1');
  PERFORM pg_temp.espera('comida: beto borra la porción de su alimento', pg_temp.como('beto', format('DELETE FROM antojo.porciones WHERE id = %L', pg_temp.id_de('beto', 'porcion'))), '1');
  PERFORM pg_temp.espera('comida: se borra', pg_temp.como('beto', format('DELETE FROM antojo.comidas WHERE id = %L', pg_temp.id_de('beto', 'comida'))), '1');
  PERFORM pg_temp.espera('comida: lo registrado queda', format('%s %s', (pg_temp.registro('habitual')).nombre, (pg_temp.registro('habitual')).comida_id IS NULL), 'Prueba t');
END $$;

-- ── Plan y eventos ───────────────────────────────────────────────────────────

INSERT INTO antojo.eventos (id, dueno, dia, tipo) SELECT pg_temp.id_de(q, 'evento'), pg_temp.id_de(q, 'cuenta'), '2026-03-10', 'cita' FROM unnest(ARRAY['ana', 'beto']) q;
INSERT INTO antojo.plan (id, dueno, dia, momento, nombre, evento_id, salteada)
SELECT pg_temp.id_de(q, p), pg_temp.id_de(q, 'cuenta'), '2026-03-10', 'cena', 'Planeada', pg_temp.id_de(q, 'evento'), p = 'plan2'
FROM unnest(ARRAY['ana', 'beto']) q CROSS JOIN unnest(ARRAY['plan1', 'plan2']) p;

-- Qué registro resolvió cada planeada, por nombre, y si figura como salteada.
CREATE FUNCTION pg_temp.del_plan(p_cual TEXT) RETURNS TEXT LANGUAGE sql AS $$
  SELECT coalesce((SELECT string_agg(r.nombre, ',') FROM antojo.registros r WHERE r.plan_id = pl.id), 'nadie') || CASE WHEN pl.salteada THEN ' salteada' ELSE '' END
  FROM antojo.plan pl WHERE pl.id = pg_temp.id_de('ana', p_cual)
$$;

DO $$
DECLARE
  v_1 JSONB := jsonb_build_object('plan_id', pg_temp.id_de('ana', 'plan1'));
  v_2 JSONB := jsonb_build_object('plan_id', pg_temp.id_de('ana', 'plan2'));
BEGIN
  PERFORM pg_temp.espera('plan: sin registro', pg_temp.del_plan('plan1'), 'nadie');
  PERFORM pg_temp.espera('plan: se confirma', pg_temp.registrar('ana', 'p1', v_1 || '{"nombre": "Primera"}'), '1');
  PERFORM pg_temp.espera('plan: queda atado', pg_temp.del_plan('plan1'), 'Primera');
  PERFORM pg_temp.espera('plan: confirmar desde otro lado no falla', pg_temp.registrar('ana', 'p1b', v_1 || '{"nombre": "Segunda"}'), '1');
  PERFORM pg_temp.espera('plan: ni duplica', pg_temp.del_plan('plan1'), 'Primera');
  PERFORM pg_temp.espera('plan: el segundo registro no existe', (pg_temp.registro('p1b')).nombre, NULL);
  PERFORM pg_temp.espera('plan: tampoco por fuera de la función', pg_temp.como('ana', format('UPDATE antojo.registros SET plan_id = %L WHERE id = %L', pg_temp.id_de('ana', 'plan1'), pg_temp.id_de('registro', 'repetido'))), '23505');
  PERFORM pg_temp.espera('plan: corregir lo comido', pg_temp.reemplazar('ana', '{p1}', 'p1c', 'Corregida'), '1');
  PERFORM pg_temp.espera('plan: conserva a cuál correspondía', pg_temp.del_plan('plan1'), 'Corregida');
  PERFORM pg_temp.espera('plan: borrar lo comido la deja sin registrar', pg_temp.como('ana', format('DELETE FROM antojo.registros WHERE id = %L', pg_temp.id_de('registro', 'p1c'))) || ' ' || pg_temp.del_plan('plan1'), '1 nadie');
  PERFORM pg_temp.espera('plan: una salteada', pg_temp.del_plan('plan2'), 'nadie salteada');
  PERFORM pg_temp.espera('plan: un registro que falla no la toca', pg_temp.registrar('ana', 'p2', v_2 || '{"items": []}') || ' ' || pg_temp.del_plan('plan2'), '22023 items_invalidos nadie salteada');
  PERFORM pg_temp.espera('plan: si al final comió, deja de estar salteada', pg_temp.registrar('ana', 'p2', v_2 || '{"nombre": "Al final"}') || ' ' || pg_temp.del_plan('plan2'), '1 Al final');
  PERFORM pg_temp.espera('plan: uno que no existe', pg_temp.registrar('ana', 'p3', jsonb_build_object('plan_id', gen_random_uuid())), '22023 plan_no_disponible');
  PERFORM pg_temp.espera('plan: borrar la planeada', pg_temp.como('ana', format('DELETE FROM antojo.plan WHERE id = %L', pg_temp.id_de('ana', 'plan2'))), '1');
  PERFORM pg_temp.espera('plan: lo comido queda', format('%s %s', (pg_temp.registro('p2')).nombre, (pg_temp.registro('p2')).plan_id IS NULL), 'Al final t');

  PERFORM pg_temp.espera('plan: una habitual no lleva calorías a ojo', pg_temp.como('ana', format($q$INSERT INTO antojo.plan (dia, momento, nombre, comida_id, kcal) VALUES ('2026-03-11', 'cena', 'x', %L, 5)$q$, pg_temp.id_de('ana', 'comida'))), '23514');
  PERFORM pg_temp.espera('evento: calidad del encuentro solo si corresponde', pg_temp.como('ana', $q$INSERT INTO antojo.eventos (dia, tipo, encuentro) VALUES ('2026-03-11', 'reunion', 5)$q$), '23514');
  PERFORM pg_temp.espera('evento: un criterio vacío no', pg_temp.como('ana', $q$INSERT INTO antojo.eventos (dia, tipo, criterios) VALUES ('2026-03-11', 'cita', ARRAY['liviano', NULL])$q$), '23514');
  PERFORM pg_temp.espera('evento: control', pg_temp.como('ana', $q$INSERT INTO antojo.eventos (dia, hora, tipo, criterios, encuentro) VALUES ('2026-03-11', '21:30', 'intimo', ARRAY['liviano', 'sin ajo'], 5)$q$), '1');
  PERFORM pg_temp.espera('evento: borrarlo', pg_temp.como('ana', format('DELETE FROM antojo.eventos WHERE id = %L', pg_temp.id_de('ana', 'evento'))), '1');
  PERFORM pg_temp.espera('evento: la comida planeada queda', pg_temp.del_plan('plan1'), 'nadie');
END $$;

-- ── IA: claves y modelos ─────────────────────────────────────────────────────

DO $$
DECLARE
  v_cifrada CONSTANT TEXT := 'v1.' || repeat('A', 16) || '.' || repeat('B', 40);
  c_clave CONSTANT TEXT := 'INSERT INTO antojo.claves_ia (proveedor, cifrada, pista) VALUES (%L, %L, %L)';
  c_modelo CONSTANT TEXT := 'INSERT INTO antojo.modelos_ia (id, proveedor, modelo, predeterminado) VALUES (%L, %L, %L, %L)';
  c_elegir CONSTANT TEXT := 'SELECT antojo.elegir_modelo_ia(%L)';
  m1 UUID := pg_temp.id_de('ana', 'modelo-1');
  m2 UUID := pg_temp.id_de('ana', 'modelo-2');
BEGIN
  PERFORM pg_temp.espera('clave: se guarda cifrada', pg_temp.como('ana', format(c_clave, 'claude', v_cifrada, 'abcd')), '1');
  PERFORM pg_temp.espera('clave: una por proveedor', pg_temp.como('ana', format(c_clave, 'claude', v_cifrada, 'abcd')), '23505');
  PERFORM pg_temp.espera('clave: sin cifrar no entra', pg_temp.como('ana', format(c_clave, 'grok', 'una-clave-inventada-sin-cifrar', 'frar')), '23514');
  PERFORM pg_temp.espera('clave: una enorme no entra', pg_temp.como('ana', format(c_clave, 'grok', v_cifrada || repeat('C', 1000), 'abcd')), '23514');
  PERFORM pg_temp.espera('clave: la pista son 4 caracteres', pg_temp.como('ana', format(c_clave, 'grok', v_cifrada, 'abcde')), '23514');
  PERFORM pg_temp.espera('clave: otro proveedor no entra', pg_temp.como('ana', format(c_clave, 'otro', v_cifrada, 'abcd')), '23514');

  PERFORM pg_temp.espera('modelo: se agrega', pg_temp.como('ana', format(c_modelo, m1, 'claude', 'modelo-uno', true)), '1');
  PERFORM pg_temp.espera('modelo: en OpenRouter va con barra', pg_temp.como('ana', format(c_modelo, m2, 'openrouter', 'empresa/modelo-dos', false)), '1');
  PERFORM pg_temp.espera('modelo: en OpenRouter sin barra no entra', pg_temp.como('ana', format(c_modelo, gen_random_uuid(), 'openrouter', 'modelo', false)), '23514');
  PERFORM pg_temp.espera('modelo: en los demás con barra no entra', pg_temp.como('ana', format(c_modelo, gen_random_uuid(), 'gemini', 'empresa/modelo', false)), '23514');
  PERFORM pg_temp.espera('modelo: con espacios no entra', pg_temp.como('ana', format(c_modelo, gen_random_uuid(), 'gemini', 'un modelo', false)), '23514');
  PERFORM pg_temp.espera('modelo: repetido no entra', pg_temp.como('ana', format(c_modelo, gen_random_uuid(), 'claude', 'modelo-uno', false)), '23505');
  PERFORM pg_temp.espera('modelo: otra persona puede tener el mismo', pg_temp.como('beto', format(c_modelo, pg_temp.id_de('beto', 'modelo-1'), 'claude', 'modelo-uno', true)), '1');
  PERFORM pg_temp.espera('modelo: un solo predeterminado', pg_temp.como('ana', format(c_modelo, gen_random_uuid(), 'gemini', 'modelo-tres', true)), '23505');

  PERFORM pg_temp.espera('elegir: cambia el predeterminado', pg_temp.como('ana', format(c_elegir, m2)), '1');
  PERFORM pg_temp.espera('elegir: queda solo ese', (SELECT string_agg(modelo, ',') FROM antojo.modelos_ia WHERE dueno = pg_temp.id_de('ana', 'cuenta') AND predeterminado), 'empresa/modelo-dos');
  PERFORM pg_temp.espera('elegir: repetirlo no cambia nada', pg_temp.como('ana', format(c_elegir, m2)), '1');
  PERFORM pg_temp.espera('elegir: uno que no existe', pg_temp.como('ana', format(c_elegir, gen_random_uuid())), '22023 no_existe');
  PERFORM pg_temp.espera('elegir: sin decir cuál', pg_temp.como('ana', 'SELECT antojo.elegir_modelo_ia(NULL)'), '22023 no_existe');
  PERFORM pg_temp.espera('elegir: si falla, sigue el que estaba', (SELECT string_agg(modelo, ',') FROM antojo.modelos_ia WHERE dueno = pg_temp.id_de('ana', 'cuenta') AND predeterminado), 'empresa/modelo-dos');
  PERFORM pg_temp.espera('elegir: el de beto no cambia', (SELECT string_agg(modelo, ',') FROM antojo.modelos_ia WHERE dueno = pg_temp.id_de('beto', 'cuenta') AND predeterminado), 'modelo-uno');
END $$;

INSERT INTO antojo.claves_ia (dueno, proveedor, cifrada, pista) VALUES (pg_temp.id_de('beto', 'cuenta'), 'grok', 'v1.' || repeat('A', 16) || '.' || repeat('B', 40), 'abcd');

-- ── Borrar mis datos ─────────────────────────────────────────────────────────

INSERT INTO antojo.dias (dueno, dia, notas) SELECT pg_temp.id_de(q, 'cuenta'), '2026-03-10', 'x' FROM unnest(ARRAY['ana', 'beto']) q;
INSERT INTO antojo.sensaciones (dueno, dia, grupo, valor) SELECT pg_temp.id_de(q, 'cuenta'), '2026-03-10', 'digestion', 2 FROM unnest(ARRAY['ana', 'beto']) q;
INSERT INTO antojo.objetivos (dueno, vigente_desde, kcal) SELECT pg_temp.id_de(q, 'cuenta'), '2026-03-10', 1 FROM unnest(ARRAY['ana', 'beto']) q;
INSERT INTO antojo.porciones (alimento_id, nombre, gramos) SELECT pg_temp.id_de(q, 'alimento'), 'taza', 90 FROM unnest(ARRAY['ana', 'beto']) q;
INSERT INTO antojo.comidas (id, dueno, nombre) VALUES (pg_temp.id_de('beto', 'comida'), pg_temp.id_de('beto', 'cuenta'), 'De beto');
INSERT INTO antojo.ingredientes (dueno, comida_id, alimento_id, gramos) VALUES (pg_temp.id_de('beto', 'cuenta'), pg_temp.id_de('beto', 'comida'), pg_temp.id_de('beto', 'alimento'), 5);

-- La tanda está en uso en lo planeado y en lo registrado: borrar la cuenta tiene que poder igual.
INSERT INTO antojo.tandas (id, dueno, comida_id, nombre, cocinada_el, porciones)
SELECT pg_temp.id_de(q, 'tanda'), pg_temp.id_de(q, 'cuenta'), pg_temp.id_de(q, 'comida'), 'Tanda', '2026-03-10', 2 FROM unnest(ARRAY['ana', 'beto']) q;
INSERT INTO antojo.tanda_items (dueno, tanda_id, alimento_id, nombre, gramos)
SELECT pg_temp.id_de(q, 'cuenta'), pg_temp.id_de(q, 'tanda'), pg_temp.id_de(q, 'alimento'), 'x', 10 FROM unnest(ARRAY['ana', 'beto']) q;
INSERT INTO antojo.plan (dueno, dia, momento, nombre, comida_id, tanda_id)
SELECT pg_temp.id_de(q, 'cuenta'), '2026-03-12', 'cena', 'x', pg_temp.id_de(q, 'comida'), pg_temp.id_de(q, 'tanda') FROM unnest(ARRAY['ana', 'beto']) q;
INSERT INTO antojo.registros (id, dueno, comido_en, zona, momento, nombre, tipo, tanda_id, tanda_porciones)
SELECT gen_random_uuid(), pg_temp.id_de(q, 'cuenta'), '2026-03-11 15:00Z', 'UTC', 'cena', 'x', 'detallado', pg_temp.id_de(q, 'tanda'), 2 FROM unnest(ARRAY['ana', 'beto']) q;
INSERT INTO antojo.listas (dueno, desde, hasta) SELECT pg_temp.id_de(q, 'cuenta'), '2026-03-10', '2026-03-16' FROM unnest(ARRAY['ana', 'beto']) q;
INSERT INTO antojo.lista_items (dueno, origen, nombre) SELECT pg_temp.id_de(q, 'cuenta'), 'mano', 'x' FROM unnest(ARRAY['ana', 'beto']) q;

-- Cuántas filas hay en cada tabla, sin RLS. Con `p_quien` NULL, las de todos menos ana.
CREATE FUNCTION pg_temp.contar(p_quien TEXT) RETURNS TABLE (tabla TEXT, n BIGINT) LANGUAGE plpgsql AS $$
DECLARE t TEXT; v_dueno TEXT;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'antojo' ORDER BY 1 LOOP
    v_dueno := CASE t
      WHEN 'porciones' THEN '(SELECT a.dueno FROM antojo.alimentos a WHERE a.id = x.alimento_id)'
      ELSE 'x.dueno' END;
    RETURN QUERY EXECUTE format('SELECT %L::text, count(*) FROM antojo.%I x WHERE CASE WHEN $1 IS NULL THEN %s IS DISTINCT FROM $2 ELSE %s = $1 END', t, t, v_dueno, v_dueno)
      USING pg_temp.id_de(p_quien, 'cuenta'), pg_temp.id_de('ana', 'cuenta');
  END LOOP;
END $$;

CREATE TEMP TABLE ajeno AS SELECT * FROM pg_temp.contar(NULL);
SELECT pg_temp.espera('borrar: antes, ana tiene filas en todas las tablas', (SELECT string_agg(tabla, ',') FROM pg_temp.contar('ana') WHERE n = 0), NULL);
SELECT pg_temp.espera('borrar: antes, beto también', (SELECT string_agg(tabla, ',') FROM pg_temp.contar('beto') WHERE n = 0), NULL);
UPDATE antojo.preferencias SET consentimiento_version = NULL WHERE dueno = pg_temp.id_de('ana', 'cuenta');
SELECT pg_temp.espera('borrar: anda con el consentimiento retirado', pg_temp.como('ana', 'SELECT antojo.borrar_mis_datos()'), '1');
SELECT pg_temp.espera('borrar: no queda nada de ana', (SELECT string_agg(tabla || ' ' || n, ',') FROM pg_temp.contar('ana') WHERE n > 0), NULL);
SELECT pg_temp.espera('borrar: lo de los demás y el catálogo quedan igual',
  (SELECT string_agg(tabla || ' ' || n, ',') FROM (SELECT * FROM pg_temp.contar(NULL) EXCEPT SELECT * FROM ajeno) d), NULL);

-- Borrar la cuenta entera se lleva todo, aunque un alimento propio esté en uso en una comida.
DELETE FROM auth.users WHERE id = pg_temp.id_de('beto', 'cuenta');
SELECT pg_temp.espera('cuenta borrada: no queda nada de beto', (SELECT string_agg(tabla || ' ' || n, ',') FROM pg_temp.contar('beto') WHERE n > 0), NULL);

SELECT CASE WHEN bien THEN 'ok' ELSE 'FALLA' END || ' · ' || caso FROM resultados ORDER BY n;
DO $$
DECLARE v_mal INT := (SELECT count(*) FROM resultados WHERE NOT bien); v_total INT := (SELECT count(*) FROM resultados);
BEGIN
  IF v_mal > 0 THEN RAISE EXCEPTION 'registro: fallaron % de %', v_mal, v_total; END IF;
  RAISE NOTICE 'registro: % comprobaciones, todas bien', v_total;
END $$;
ROLLBACK;
