-- Recetas, tandas y lista de compras: lo que se cocina, lo que queda y lo que hay que comprar.
--
-- Corre con tests/integracion/esquema.integracion.test.ts. Personas inventadas, sin datos que queden: termina en ROLLBACK.
-- Los valores esperados están calculados a mano, con la cuenta al lado: repetir la fórmula de la base no probaría nada.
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

-- Como `como`, pero devuelve lo que contestó la función, o el error.
CREATE FUNCTION pg_temp.dice(p_quien TEXT, p_sql TEXT) RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE v_r TEXT;
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', pg_temp.id_de(p_quien, 'cuenta'), 'role', 'authenticated', 'aal', 'aal1')::text, true);
  SET LOCAL ROLE authenticated;
  BEGIN
    EXECUTE p_sql INTO v_r;
  EXCEPTION WHEN OTHERS THEN
    v_r := SQLSTATE || CASE WHEN SQLERRM ~ '^[a-z_]+$' THEN ' ' || SQLERRM ELSE '' END;
  END;
  RESET ROLE;
  RETURN v_r;
END $$;

-- ── Recetas ──────────────────────────────────────────────────────────────────

INSERT INTO antojo.alimentos (id, dueno, nombre, estado, kcal, proteinas_g, carbohidratos_g, grasas_g, fibra_g, sodio_mg, calcio_mg, hierro_mg, origen, origen_codigo) VALUES
  (pg_temp.id_de('cat', 'harina'), NULL, 'Harina', 'crudo', 350, 10, 75, 1.5, NULL, 4, 15, 4, 'manual', 'prueba-cocina-harina'),
  (pg_temp.id_de('ana', 'queso'), pg_temp.id_de('ana', 'cuenta'), 'Queso', 'listo', 300, 20, 2, 24, 0, 600, 500, 0.5, 'manual', NULL);
INSERT INTO antojo.porciones (id, alimento_id, nombre, gramos) VALUES (pg_temp.id_de('ana', 'trozo'), pg_temp.id_de('ana', 'queso'), 'trozo', 125);

-- Entera: 400 g de harina (1400 kcal, 40 g de proteínas) y 250 g de queso (750 kcal, 50 g). Rinde 4.
CREATE FUNCTION pg_temp.guardar_tarta(p_cambios JSONB) RETURNS TEXT LANGUAGE sql AS $$
  SELECT pg_temp.como('ana', format('SELECT antojo.guardar_comida(%L)', jsonb_build_object('id', pg_temp.id_de('ana', 'tarta'), 'nombre', 'Tarta',
    'ingredientes', jsonb_build_array(
      jsonb_build_object('alimento_id', pg_temp.id_de('cat', 'harina'), 'gramos', 400),
      jsonb_build_object('alimento_id', pg_temp.id_de('ana', 'queso'), 'porcion_id', pg_temp.id_de('ana', 'trozo'), 'cantidad', 2, 'gramos', 250))) || p_cambios))
$$;
CREATE FUNCTION pg_temp.tarta() RETURNS TEXT LANGUAGE sql AS
  $$ SELECT format('%s [%s] [%s]', nombre, rinde, preparacion) FROM antojo.comidas WHERE id = pg_temp.id_de('ana', 'tarta') $$;

DO $$
BEGIN
  PERFORM pg_temp.espera('receta: se guarda', pg_temp.guardar_tarta('{"rinde": 4, "preparacion": "Al horno"}'), '1');
  PERFORM pg_temp.espera('receta: con cuánto rinde y cómo se hace', pg_temp.tarta(), 'Tarta [4] [Al horno]');
  PERFORM pg_temp.espera('receta: una app de antes la edita', pg_temp.guardar_tarta('{"nombre": "Tarta vieja"}'), '1');
  PERFORM pg_temp.espera('receta: y sigue siendo receta', pg_temp.tarta(), 'Tarta vieja [4] [Al horno]');
  PERFORM pg_temp.espera('receta: se la pasa a habitual', pg_temp.guardar_tarta('{"rinde": null}'), '1');
  PERFORM pg_temp.espera('receta: queda sin rinde', pg_temp.tarta(), 'Tarta [] [Al horno]');
  PERFORM pg_temp.espera('receta: no puede rendir 0', pg_temp.guardar_tarta('{"rinde": 0}'), '23514');
  PERFORM pg_temp.espera('receta: ni NaN', pg_temp.guardar_tarta('{"rinde": "NaN"}'), '23514');
  PERFORM pg_temp.espera('receta: vuelve a serlo', pg_temp.guardar_tarta('{"rinde": 4}') || ' ' || pg_temp.tarta(), '1 Tarta [4] [Al horno]');
END $$;

-- ── Cocinar ──────────────────────────────────────────────────────────────────

CREATE FUNCTION pg_temp.cocinar(p_cual TEXT, p_cambios JSONB DEFAULT '{}', p_quien TEXT DEFAULT 'ana') RETURNS TEXT LANGUAGE sql AS $$
  SELECT pg_temp.dice(p_quien, format($q$SELECT (r ->> 'repetido') || ' ' || (r ->> 'planeadas') FROM antojo.cocinar(%L) r$q$, jsonb_build_object(
    'id', pg_temp.id_de('tanda', p_cual), 'comida_id', pg_temp.id_de('ana', 'tarta'), 'cocinada_el', '2026-05-04') || p_cambios))
$$;
-- Porciones y, por ítem: gramos, cantidad, kcal, proteínas y fibra («-» es sin dato).
CREATE FUNCTION pg_temp.tanda(p_cual TEXT) RETURNS TEXT LANGUAGE sql AS $$
  SELECT format('%s x%s: ', t.nombre, trim_scale(t.porciones)) || (
    SELECT string_agg(format('%s %sg x%s %s %s %s', i.nombre, trim_scale(i.gramos), trim_scale(i.cantidad), trim_scale(i.kcal), trim_scale(i.proteinas_g), coalesce(trim_scale(i.fibra_g)::text, '-')), ', ' ORDER BY i.orden)
    FROM antojo.tanda_items i WHERE i.tanda_id = t.id)
  FROM antojo.tandas t WHERE t.id = pg_temp.id_de('tanda', p_cual)
$$;
CREATE FUNCTION pg_temp.quedan(p_cual TEXT) RETURNS TEXT LANGUAGE sql AS $$
  SELECT trim_scale(t.porciones - t.descartadas - coalesce((SELECT sum(r.tanda_porciones) FROM antojo.registros r WHERE r.tanda_id = t.id), 0))::text
  FROM antojo.tandas t WHERE t.id = pg_temp.id_de('tanda', p_cual)
$$;

DO $$
BEGIN
  PERFORM pg_temp.espera('cocinar: una vez', pg_temp.cocinar('una'), 'false 0');
  PERFORM pg_temp.espera('cocinar: una vez da lo que rinde', pg_temp.tanda('una'), 'Tarta x4: Harina 400g x1 1400 40 -, Queso 250g x2 750 50 0');
  -- Una vez y media: 6 porciones, 600 g de harina (2100 kcal, 60 g) y 375 g de queso (1125 kcal, 75 g).
  PERFORM pg_temp.espera('cocinar: una vez y media', pg_temp.cocinar('media', '{"veces": 1.5}'), 'false 0');
  PERFORM pg_temp.espera('cocinar: una vez y media, todo por 1,5', pg_temp.tanda('media'), 'Tarta x6: Harina 600g x1.5 2100 60 -, Queso 375g x3 1125 75 0');
  PERFORM pg_temp.espera('cocinar: dos veces, y rindió 10', pg_temp.cocinar('diez', '{"veces": 2, "porciones": 10}'), 'false 0');
  PERFORM pg_temp.espera('cocinar: las porciones dichas no cambian lo que lleva', pg_temp.tanda('diez'), 'Tarta x10: Harina 800g x2 2800 80 -, Queso 500g x4 1500 100 0');

  PERFORM pg_temp.espera('cocinar: reintento', pg_temp.cocinar('una', '{"veces": 3}'), 'true 0');
  PERFORM pg_temp.espera('cocinar: el reintento no cambia ni duplica', pg_temp.tanda('una'), 'Tarta x4: Harina 400g x1 1400 40 -, Queso 250g x2 750 50 0');
  PERFORM pg_temp.espera('cocinar: con el id de otra persona', pg_temp.cocinar('una', '{}', 'beto'), '22023 comida_no_disponible');
  PERFORM pg_temp.espera('cocinar: 0 veces', pg_temp.cocinar('mala', '{"veces": 0}'), '22023 porciones_invalidas');
  PERFORM pg_temp.espera('cocinar: veces NaN', pg_temp.cocinar('mala', '{"veces": "NaN"}'), '22023 porciones_invalidas');
  PERFORM pg_temp.espera('cocinar: 0 porciones', pg_temp.cocinar('mala', '{"porciones": 0}'), '22023 porciones_invalidas');
  PERFORM pg_temp.espera('cocinar: porciones NaN', pg_temp.cocinar('mala', '{"porciones": "NaN"}'), '22023 porciones_invalidas');
  PERFORM pg_temp.espera('cocinar: 501 porciones', pg_temp.cocinar('mala', '{"porciones": 501}'), '22023 porciones_invalidas');
  PERFORM pg_temp.espera('cocinar: sin id', pg_temp.cocinar('mala', '{"id": null}'), '22023 falta_id');
  PERFORM pg_temp.espera('cocinar: una comida que no existe', pg_temp.cocinar('mala', jsonb_build_object('comida_id', gen_random_uuid())), '22023 comida_no_disponible');
  PERFORM pg_temp.espera('cocinar: nada de eso dejó una tanda', pg_temp.tanda('mala'), NULL);
  PERFORM pg_temp.espera('cocinar: con plan_ids null', pg_temp.cocinar('sin plan', '{"plan_ids": null}'), 'false 0');
END $$;

-- ── Registrar de una tanda ───────────────────────────────────────────────────

CREATE FUNCTION pg_temp.pedido(p_cual TEXT, p_cambios JSONB) RETURNS JSONB LANGUAGE sql AS $$
  SELECT jsonb_build_object('id', pg_temp.id_de('registro', p_cual), 'comido_en', '2026-05-04T15:00:00Z', 'zona', 'America/Argentina/Buenos_Aires',
    'momento', 'almuerzo', 'nombre', p_cual, 'tipo', 'detallado') || p_cambios
$$;
-- Devuelve si fue un reintento, o el error.
CREATE FUNCTION pg_temp.comer(p_cual TEXT, p_tanda TEXT, p_porciones NUMERIC DEFAULT NULL, p_cambios JSONB DEFAULT '{}') RETURNS TEXT LANGUAGE sql AS $$
  SELECT pg_temp.dice('ana', format($q$SELECT antojo.registrar_comida(%L) ->> 'repetido'$q$, pg_temp.pedido(p_cual,
    jsonb_strip_nulls(jsonb_build_object('tanda_id', pg_temp.id_de('tanda', p_tanda), 'porciones', p_porciones)) || p_cambios)))
$$;
CREATE FUNCTION pg_temp.corregir(p_viejo TEXT, p_nuevo TEXT, p_cambios JSONB) RETURNS TEXT LANGUAGE sql AS $$
  SELECT pg_temp.dice('ana', format($q$SELECT antojo.reemplazar_registro(%L, %L) ->> 'repetido'$q$, ARRAY[pg_temp.id_de('registro', p_viejo)], pg_temp.pedido(p_nuevo, p_cambios)))
$$;
CREATE FUNCTION pg_temp.comido(p_cual TEXT) RETURNS TEXT LANGUAGE sql AS $$
  SELECT string_agg(format('%s %sg x%s %s %s %s', i.nombre, trim_scale(i.gramos), trim_scale(i.cantidad), trim_scale(i.kcal), trim_scale(i.proteinas_g), coalesce(trim_scale(i.fibra_g)::text, '-')), ', ' ORDER BY i.orden)
  FROM antojo.registro_items i WHERE i.registro_id = pg_temp.id_de('registro', p_cual)
$$;
-- De qué tanda salió y cuántas porciones se llevó.
CREATE FUNCTION pg_temp.salio_de(p_cual TEXT) RETURNS TEXT LANGUAGE sql AS $$
  SELECT format('%s %s', CASE r.tanda_id WHEN pg_temp.id_de('tanda', 'una') THEN 'una' WHEN pg_temp.id_de('tanda', 'media') THEN 'media' ELSE coalesce(r.tanda_id::text, 'ninguna') END, trim_scale(r.tanda_porciones))
  FROM antojo.registros r WHERE r.id = pg_temp.id_de('registro', p_cual)
$$;
CREATE FUNCTION pg_temp.descartar(p_cual TEXT, p_cuantas NUMERIC) RETURNS TEXT LANGUAGE sql AS
  $$ SELECT pg_temp.como('ana', format('UPDATE antojo.tandas SET descartadas = %s WHERE id = %L', p_cuantas, pg_temp.id_de('tanda', p_cual))) $$;

DO $$
DECLARE
  c_harina UUID := pg_temp.id_de('cat', 'harina');
  c_queso UUID := pg_temp.id_de('ana', 'queso');
  v RECORD;
  i INT;
BEGIN
  -- Un cuarto de la entera: 100 g de harina (350 kcal) y 62,5 g de queso (187,5 kcal). Son 537,5 kcal.
  PERFORM pg_temp.espera('tanda: se come una porción, sin decir cuántas', pg_temp.comer('c1', 'una'), 'false');
  PERFORM pg_temp.espera('tanda: aporta un cuarto', pg_temp.comido('c1'), 'Harina 100g x0.25 350 10 -, Queso 62.5g x0.5 187.5 12.5 0');
  SELECT sum(kcal) kcal, sum(proteinas_g) p, sum(carbohidratos_g) c, sum(grasas_g) g, sum(sodio_mg) na, sum(calcio_mg) ca, sum(hierro_mg) fe INTO v
  FROM antojo.registro_items WHERE registro_id = pg_temp.id_de('registro', 'c1');
  PERFORM pg_temp.espera('tanda: y el total de cada nutriente', concat_ws(' ', trim_scale(v.kcal), trim_scale(v.p), trim_scale(v.c), trim_scale(v.g), trim_scale(v.na), trim_scale(v.ca), trim_scale(v.fe)), '537.5 22.5 76.25 16.5 379 327.5 4.3125');
  PERFORM pg_temp.espera('tanda: el registro sabe de qué receta salió', (SELECT (comida_id = pg_temp.id_de('ana', 'tarta'))::text FROM antojo.registros WHERE id = pg_temp.id_de('registro', 'c1')), 'true');
  PERFORM pg_temp.espera('tanda: quedan 3', pg_temp.quedan('una'), '3');
  PERFORM pg_temp.espera('tanda: los ítems que mande la app no cuentan', pg_temp.comer('c2', 'una', 1.5, jsonb_build_object('items', jsonb_build_array(jsonb_build_object('alimento_id', c_harina, 'gramos', 9999)))), 'false');
  PERFORM pg_temp.espera('tanda: una porción y media', pg_temp.comido('c2'), 'Harina 150g x0.375 525 15 -, Queso 93.75g x0.75 281.25 18.75 0');
  PERFORM pg_temp.espera('tanda: quedan 1,5', pg_temp.quedan('una'), '1.5');

  -- Lo cocinado es una foto.
  PERFORM pg_temp.espera('foto: cambia la receta', pg_temp.guardar_tarta('{"rinde": 8, "nombre": "Otra"}'), '1');
  PERFORM pg_temp.espera('foto: cambia el alimento', pg_temp.como('ana', format('UPDATE antojo.alimentos SET kcal = 1, nombre = %L WHERE id = %L', 'Otro queso', c_queso)), '1');
  PERFORM pg_temp.espera('foto: la tanda sigue igual', pg_temp.tanda('una'), 'Tarta x4: Harina 400g x1 1400 40 -, Queso 250g x2 750 50 0');
  PERFORM pg_temp.espera('foto: se come otra porción', pg_temp.comer('c3', 'una', 1), 'false');
  PERFORM pg_temp.espera('foto: y aporta lo de cuando se cocinó', pg_temp.comido('c3'), 'Harina 100g x0.25 350 10 -, Queso 62.5g x0.5 187.5 12.5 0');
  UPDATE antojo.alimentos SET kcal = 300, nombre = 'Queso' WHERE id = c_queso;
  PERFORM pg_temp.guardar_tarta('{"rinde": 4}');

  PERFORM pg_temp.espera('tope: queda media y se pide una', pg_temp.comer('c4', 'una', 1), '22023 sin_porciones');
  PERFORM pg_temp.espera('tope: no se guardó nada', pg_temp.salio_de('c4'), NULL);
  PERFORM pg_temp.espera('tope: tampoco por fuera de la función', pg_temp.como('ana', format('UPDATE antojo.registros SET tanda_porciones = 2 WHERE id = %L', pg_temp.id_de('registro', 'c1'))), '22023 sin_porciones');
  PERFORM pg_temp.espera('tope: la que queda sí', pg_temp.comer('c4', 'una', 0.5), 'false');
  PERFORM pg_temp.espera('tope: no queda ninguna', pg_temp.quedan('una'), '0');
  PERFORM pg_temp.espera('reintento: el de la última porción', pg_temp.comer('c4', 'una', 0.5), 'true');
  PERFORM pg_temp.espera('reintento: no descuenta de nuevo', pg_temp.quedan('una'), '0');
  PERFORM pg_temp.espera('tope: borrar lo comido la devuelve', pg_temp.como('ana', format('DELETE FROM antojo.registros WHERE id = %L', pg_temp.id_de('registro', 'c4'))) || ' ' || pg_temp.quedan('una'), '1 0.5');

  PERFORM pg_temp.espera('porciones: 0', pg_temp.comer('mala', 'media', 0), '22023 porciones_invalidas');
  PERFORM pg_temp.espera('porciones: negativas', pg_temp.comer('mala', 'media', -1), '22023 porciones_invalidas');
  PERFORM pg_temp.espera('porciones: NaN', pg_temp.comer('mala', 'media', 1, '{"porciones": "NaN"}'), '22023 porciones_invalidas');
  PERFORM pg_temp.espera('porciones: a ojo no sale de una tanda', pg_temp.comer('mala', 'media', 1, '{"tipo": "estimacion"}'), '22023 items_invalidos');
  PERFORM pg_temp.espera('porciones: de una tanda que no existe', pg_temp.comer('mala', 'no hay', 1), '22023 tanda_no_disponible');

  -- Tercios: 1/3 no es exacto y tres veces tiene que entrar en 1.
  PERFORM pg_temp.cocinar('tercios', '{"porciones": 1}');
  FOR i IN 1..3 LOOP
    PERFORM pg_temp.espera('tercios: el ' || i, pg_temp.comer('t' || i, 'tercios', 0.3334), 'false');
  END LOOP;
  -- 0,3334 de 1400 y de 750.
  PERFORM pg_temp.espera('tercios: cada uno aporta un tercio', pg_temp.comido('t3'), 'Harina 133.36g x0.3334 466.76 13.336 -, Queso 83.35g x0.6668 250.05 16.67 0');
  PERFORM pg_temp.espera('tercios: un cuarto más ya no entra', pg_temp.comer('t4', 'tercios', 0.25), '22023 sin_porciones');

  -- Una pizca repartida en muchas porciones no puede redondear a 0: no entraría.
  INSERT INTO antojo.comidas (id, dueno, nombre, rinde) VALUES (pg_temp.id_de('ana', 'pizca'), pg_temp.id_de('ana', 'cuenta'), 'Pizca', 100);
  INSERT INTO antojo.ingredientes (dueno, comida_id, alimento_id, cantidad, gramos) VALUES (pg_temp.id_de('ana', 'cuenta'), pg_temp.id_de('ana', 'pizca'), c_harina, 0.001, 0.001);
  PERFORM pg_temp.cocinar('pizca', jsonb_build_object('comida_id', pg_temp.id_de('ana', 'pizca')));
  PERFORM pg_temp.espera('pizca: se puede registrar', pg_temp.comer('pizca', 'pizca', 1) || ' ' || pg_temp.comido('pizca'), 'false Harina 0.0001g x0.0001 0 0 -');
END $$;

-- ── Una app abierta de antes ─────────────────────────────────────────────────

-- No sabe de porciones: manda la receta entera, sin `por_porcion`.
DO $$
DECLARE
  c_ana UUID := pg_temp.id_de('ana', 'cuenta');
  v_entera JSONB := jsonb_build_object('comida_id', pg_temp.id_de('ana', 'tarta'), 'items', jsonb_build_array(jsonb_build_object('alimento_id', pg_temp.id_de('cat', 'harina'), 'gramos', 400)));
  v_suelta JSONB := jsonb_build_object('items', jsonb_build_array(jsonb_build_object('alimento_id', pg_temp.id_de('cat', 'harina'), 'gramos', 80)));
  v_plan JSONB := jsonb_build_object('plan_id', pg_temp.id_de('ana', 'p vieja'));
BEGIN
  INSERT INTO antojo.comidas (id, dueno, nombre) VALUES (pg_temp.id_de('ana', 'vieja'), c_ana, 'Vieja');
  INSERT INTO antojo.plan (id, dueno, dia, momento, nombre, comida_id, tanda_id) VALUES (pg_temp.id_de('ana', 'p vieja'), c_ana, '2026-05-05', 'cena', 'Vieja', pg_temp.id_de('ana', 'vieja'), pg_temp.id_de('tanda', 'media'));
  PERFORM pg_temp.espera('app de antes: una receta entera no entra como una porción', pg_temp.comer('v1', NULL, NULL, v_entera), '22023 app_desactualizada');
  PERFORM pg_temp.espera('app de antes: ni una planeada de una tanda sin descontarla', pg_temp.comer('v1', NULL, NULL, v_suelta || v_plan), '22023 app_desactualizada');
  PERFORM pg_temp.espera('app de antes: no se guardó nada', pg_temp.comido('v1'), NULL);
  PERFORM pg_temp.espera('app de antes: una habitual sí', pg_temp.comer('v2', NULL, NULL, v_suelta || jsonb_build_object('comida_id', pg_temp.id_de('ana', 'vieja'))), 'false');
  PERFORM pg_temp.espera('app de ahora: la receta por porción sí', pg_temp.comer('v3', NULL, NULL, v_entera || '{"por_porcion": true}'), 'false');
  PERFORM pg_temp.espera('app de ahora: y la planeada sin descontar también', pg_temp.comer('v4', NULL, NULL, v_suelta || v_plan || '{"por_porcion": true}'), 'false');
  PERFORM pg_temp.espera('app de antes: el reintento de lo guardado vale', pg_temp.comer('v3', NULL, NULL, v_entera), 'true');
  PERFORM pg_temp.espera('app de antes: corregir lo registrado sí, parte de lo que ya tenía', pg_temp.corregir('v3', 'v5', v_entera), 'false');
END $$;

-- ── Descartar ────────────────────────────────────────────────────────────────

DO $$
BEGIN
  PERFORM pg_temp.comer('m1', 'media', 2);
  PERFORM pg_temp.espera('descartar: de 6 se comieron 2 y se tiran 3', pg_temp.descartar('media', 3) || ' ' || pg_temp.quedan('media'), '1 1');
  PERFORM pg_temp.espera('descartar: más de las que quedan no', pg_temp.descartar('media', 5), '22023 sin_porciones');
  PERFORM pg_temp.espera('descartar: las tiradas no se comen', pg_temp.comer('m2', 'media', 2), '22023 sin_porciones');
  PERFORM pg_temp.espera('descartar: negativas no', pg_temp.descartar('media', -1), '23514');
  PERFORM pg_temp.espera('descartar: NaN no', pg_temp.como('ana', format($q$UPDATE antojo.tandas SET descartadas = 'NaN' WHERE id = %L$q$, pg_temp.id_de('tanda', 'media'))), '23514');
  PERFORM pg_temp.espera('descartar: rindió menos de lo que ya se comió, no', pg_temp.como('ana', format('UPDATE antojo.tandas SET descartadas = 0, porciones = 1 WHERE id = %L', pg_temp.id_de('tanda', 'media'))), '22023 sin_porciones');
  PERFORM pg_temp.espera('descartar: se corrige', pg_temp.descartar('media', 0) || ' ' || pg_temp.quedan('media'), '1 4');
END $$;

-- ── Corregir lo registrado de una tanda ──────────────────────────────────────

DO $$
DECLARE
  v_media JSONB := jsonb_build_object('tanda_id', pg_temp.id_de('tanda', 'media'));
  v_items JSONB := jsonb_build_object('items', jsonb_build_array(jsonb_build_object('alimento_id', pg_temp.id_de('cat', 'harina'), 'gramos', 20)));
BEGIN
  -- De 6 porciones, 3 son la mitad: 300 g de harina y 187,5 g de queso.
  PERFORM pg_temp.espera('corregir: de 2 porciones a 3', pg_temp.corregir('m1', 'm3', v_media || '{"porciones": 3}'), 'false');
  PERFORM pg_temp.espera('corregir: se lleva 3', pg_temp.salio_de('m3') || ' ' || pg_temp.quedan('media'), 'media 3 3');
  PERFORM pg_temp.espera('corregir: con lo que aportan 3', pg_temp.comido('m3'), 'Harina 300g x0.75 1050 30 -, Queso 187.5g x1.5 562.5 37.5 0');
  PERFORM pg_temp.espera('corregir: reintento', pg_temp.corregir('m1', 'm3', v_media || '{"porciones": 3}') || ' ' || pg_temp.quedan('media'), 'true 3');
  PERFORM pg_temp.espera('corregir: las propias cuentan como libres', pg_temp.corregir('m3', 'm4', v_media || '{"porciones": 6}') || ' ' || pg_temp.quedan('media'), 'false 0');
  PERFORM pg_temp.espera('corregir: 7 no hay', pg_temp.corregir('m4', 'm5', v_media || '{"porciones": 7}'), '22023 sin_porciones');
  PERFORM pg_temp.espera('corregir: si falla, el que estaba sigue', pg_temp.salio_de('m4'), 'media 6');
  PERFORM pg_temp.espera('corregir: los ítems, sin nombrar la tanda', pg_temp.corregir('m4', 'm6', v_items), 'false');
  PERFORM pg_temp.espera('corregir: los ítems son los nuevos', pg_temp.comido('m6'), 'Harina 20g x1 70 2 -');
  PERFORM pg_temp.espera('corregir: y la porción sigue descontada', pg_temp.salio_de('m6') || ' ' || pg_temp.quedan('media'), 'media 6 0');
  PERFORM pg_temp.espera('corregir: reintento sin nombrar la tanda', pg_temp.corregir('m4', 'm6', v_items) || ' ' || pg_temp.salio_de('m6'), 'true media 6');
  PERFORM pg_temp.espera('corregir: con tanda_id null se suelta', pg_temp.corregir('m6', 'm7', v_items || '{"tanda_id": null}') || ' ' || pg_temp.salio_de('m7') || ' ' || pg_temp.quedan('media'), 'false ninguna  6');
END $$;

-- ── Tandas y plan ────────────────────────────────────────────────────────────

INSERT INTO antojo.comidas (id, dueno, nombre) VALUES (pg_temp.id_de('ana', 'otra'), pg_temp.id_de('ana', 'cuenta'), 'Otra');
INSERT INTO antojo.plan (id, dueno, dia, momento, nombre, comida_id, salteada, tanda_id)
SELECT pg_temp.id_de('ana', p), pg_temp.id_de('ana', 'cuenta'), '2026-05-05', 'cena', p, pg_temp.id_de('ana', CASE p WHEN 'p otra' THEN 'otra' ELSE 'tarta' END),
  p = 'p salteada', CASE p WHEN 'p con tanda' THEN pg_temp.id_de('tanda', 'una') END
FROM unnest(ARRAY['p1', 'p2', 'p3', 'p otra', 'p salteada', 'p con tanda', 'p comida']) p;
CREATE FUNCTION pg_temp.planeadas_de(p_cual TEXT) RETURNS TEXT LANGUAGE sql AS
  $$ SELECT string_agg(nombre, ',' ORDER BY nombre) FROM antojo.plan WHERE tanda_id = pg_temp.id_de('tanda', p_cual) $$;
CREATE FUNCTION pg_temp.cambiar(p_cual TEXT, p_que TEXT) RETURNS TEXT LANGUAGE sql AS
  $$ SELECT pg_temp.como('ana', format('UPDATE antojo.plan SET %s WHERE id = %L', p_que, pg_temp.id_de('ana', p_cual))) $$;

DO $$
DECLARE
  v_plan JSONB := jsonb_build_object('plan_ids', (SELECT jsonb_agg(pg_temp.id_de('ana', p)) FROM unnest(ARRAY['p1', 'p2', 'p otra', 'p salteada', 'p con tanda', 'p comida', 'no hay']) p));
  v_otra TEXT := quote_literal(pg_temp.id_de('ana', 'otra'));
BEGIN
  PERFORM pg_temp.comer('del plan', 'media', 1, jsonb_build_object('plan_id', pg_temp.id_de('ana', 'p comida')));
  PERFORM pg_temp.espera('plan: se cocina para 7 y sirven 2', pg_temp.cocinar('planeada', v_plan), 'false 2');
  PERFORM pg_temp.espera('plan: no las de otro plato, ni las resueltas, ni las que ya salen de otra', pg_temp.planeadas_de('planeada'), 'p1,p2');
  PERFORM pg_temp.espera('plan: la que tenía tanda la conserva', pg_temp.planeadas_de('una'), 'p con tanda');
  PERFORM pg_temp.espera('plan: el reintento no cambia nada', pg_temp.cocinar('planeada', v_plan) || ' ' || pg_temp.planeadas_de('planeada'), 'true 0 p1,p2');
  PERFORM pg_temp.espera('plan: se registra la planeada', pg_temp.comer('de p1', 'planeada', 1, jsonb_build_object('plan_id', pg_temp.id_de('ana', 'p1'))) || ' ' || pg_temp.quedan('planeada'), 'false 3');
  PERFORM pg_temp.espera('plan: confirmar desde otro lado no descuenta dos veces', pg_temp.comer('de p1 bis', 'planeada', 1, jsonb_build_object('plan_id', pg_temp.id_de('ana', 'p1'))) || ' ' || pg_temp.quedan('planeada'), 'true 3');
  DELETE FROM antojo.plan WHERE id = pg_temp.id_de('ana', 'p1');
  PERFORM pg_temp.espera('reintento: aunque se haya borrado la planeada', pg_temp.comer('de p1', 'planeada', 1, jsonb_build_object('plan_id', pg_temp.id_de('ana', 'p1'))) || ' ' || pg_temp.quedan('planeada'), 'true 3');

  PERFORM pg_temp.espera('plan: una de tanda no lleva calorías a ojo', pg_temp.cambiar('p2', 'kcal = 5'), '23514');
  PERFORM pg_temp.espera('plan: 0 porciones no', pg_temp.cambiar('p2', 'porciones = 0'), '23514');
  PERFORM pg_temp.espera('plan: moverla de día no suelta la tanda', pg_temp.cambiar('p2', $q$dia = '2026-05-06'$q$) || ' ' || pg_temp.planeadas_de('planeada'), '1 p2');
  PERFORM pg_temp.espera('plan: una app de antes la cambia por otro plato y deja de salir de la tanda', pg_temp.cambiar('p2', 'comida_id = ' || v_otra) || coalesce(pg_temp.planeadas_de('planeada'), ' nada'), '1 nada');
  PERFORM pg_temp.espera('plan: cambiar plato y tanda a la vez', pg_temp.cambiar('p2', format('comida_id = %L, tanda_id = %L', pg_temp.id_de('ana', 'tarta'), pg_temp.id_de('tanda', 'planeada'))) || ' ' || pg_temp.planeadas_de('planeada'), '1 p2');
  PERFORM pg_temp.espera('plan: o por algo a ojo', pg_temp.cambiar('p2', $q$comida_id = NULL, nombre = 'Afuera', kcal = 700$q$) || coalesce(pg_temp.planeadas_de('planeada'), ' nada'), '1 nada');
END $$;

-- ── Borrar lo que está en uso ────────────────────────────────────────────────

DO $$
BEGIN
  PERFORM pg_temp.espera('borrar: un alimento de la receta no', pg_temp.como('ana', format('DELETE FROM antojo.alimentos WHERE id = %L', pg_temp.id_de('ana', 'queso'))), '23503');
  PERFORM pg_temp.espera('borrar: la receta', pg_temp.como('ana', format('DELETE FROM antojo.comidas WHERE id = %L', pg_temp.id_de('ana', 'tarta'))), '1');
  PERFORM pg_temp.espera('borrar: ahora sí el alimento', pg_temp.como('ana', format('DELETE FROM antojo.alimentos WHERE id = %L', pg_temp.id_de('ana', 'queso'))), '1');
  PERFORM pg_temp.espera('borrar: la tanda sigue entera', pg_temp.tanda('una'), 'Tarta x4: Harina 400g x1 1400 40 -, Queso 250g x2 750 50 0');
  PERFORM pg_temp.espera('borrar: lo planeado de esa tanda también', pg_temp.planeadas_de('una'), 'p con tanda');
  PERFORM pg_temp.espera('borrar: y se puede comer', pg_temp.comer('sin receta', 'una', 0.5) || ' ' || pg_temp.comido('sin receta'), 'false Harina 50g x0.125 175 5 -, Queso 31.25g x0.25 93.75 6.25 0');
  PERFORM pg_temp.espera('reintento: cocinar, con la receta borrada', pg_temp.cocinar('una'), 'true 0');

  PERFORM pg_temp.espera('borrar: la tanda', pg_temp.como('ana', format('DELETE FROM antojo.tandas WHERE id = %L', pg_temp.id_de('tanda', 'una'))), '1');
  PERFORM pg_temp.espera('borrar: con sus ítems', (SELECT count(*)::text FROM antojo.tanda_items WHERE tanda_id = pg_temp.id_de('tanda', 'una')), '0');
  PERFORM pg_temp.espera('borrar: lo comido queda', pg_temp.comido('c1'), 'Harina 100g x0.25 350 10 -, Queso 62.5g x0.5 187.5 12.5 0');
  PERFORM pg_temp.espera('borrar: sin tanda', pg_temp.salio_de('c1'), 'ninguna 1');
  PERFORM pg_temp.espera('borrar: lo planeado queda, sin tanda', (SELECT (tanda_id IS NULL)::text FROM antojo.plan WHERE id = pg_temp.id_de('ana', 'p con tanda')), 'true');
  PERFORM pg_temp.espera('reintento: registrar, con la tanda borrada', pg_temp.comer('sin receta', 'una', 0.5), 'true');
END $$;

-- ── Lista de compras ─────────────────────────────────────────────────────────

INSERT INTO antojo.alimentos (id, nombre, estado, rubro, compra_id, compra_nombre, compra_factor, dueno, origen_codigo)
SELECT pg_temp.id_de('cat', v.cual), v.nombre, v.estado, v.rubro, CASE WHEN v.crudo IS NOT NULL THEN pg_temp.id_de('cat', v.crudo) END, v.compra, v.factor, NULL, 'prueba-cocina-' || v.cual
FROM (VALUES
  ('pollo', 'Pollo', 'crudo', 'carniceria', NULL, NULL, NULL),
  ('pollo cocido', 'Pollo a la plancha', 'cocido', 'carniceria', 'pollo', NULL, 1.4),
  ('lentejas', 'Lentejas cocidas', 'cocido', 'almacen', NULL, 'Lentejas secas', 0.4),
  ('guiso', 'Lentejas de guiso', 'cocido', 'almacen', NULL, 'lentejas Secas', 0.5),
  ('pure', 'Puré', 'cocido', 'verduleria', NULL, NULL, NULL),
  ('banana', 'Banana', 'crudo', 'verduleria', NULL, NULL, 1.5),
  ('huevo', 'Huevo', 'crudo', 'almacen', NULL, 'Huevos', 1.1),
  ('huevo duro', 'Huevo duro', 'cocido', 'almacen', 'huevo', NULL, 1),
  ('agua', 'Agua', 'listo', 'no_se_compra', NULL, NULL, NULL)
) v(cual, nombre, estado, rubro, crudo, compra, factor);
INSERT INTO antojo.porciones (alimento_id, nombre, gramos, orden, predeterminada) VALUES
  (pg_temp.id_de('cat', 'huevo'), 'taza', 240, 0, true),
  (pg_temp.id_de('cat', 'huevo'), 'unidad chica', 40, 1, false),
  (pg_temp.id_de('cat', 'huevo'), 'unidad', 50, 2, true),
  (pg_temp.id_de('cat', 'banana'), 'unidad', 120, 0, false);

-- Planea una comida nueva de ana. `p_que`: {alimento: gramos}. Sin `p_rinde` es una habitual.
CREATE FUNCTION pg_temp.planear(p_cual TEXT, p_que JSONB, p_rinde NUMERIC DEFAULT NULL, p_veces INT DEFAULT 1, p_porciones NUMERIC DEFAULT 1, p_dia DATE DEFAULT '2026-05-11')
RETURNS VOID LANGUAGE sql AS $$
  INSERT INTO antojo.comidas (id, dueno, nombre, rinde) VALUES (pg_temp.id_de('ana', p_cual), pg_temp.id_de('ana', 'cuenta'), p_cual, p_rinde) ON CONFLICT DO NOTHING;
  DELETE FROM antojo.ingredientes WHERE comida_id = pg_temp.id_de('ana', p_cual);
  INSERT INTO antojo.ingredientes (dueno, comida_id, alimento_id, gramos)
  SELECT pg_temp.id_de('ana', 'cuenta'), pg_temp.id_de('ana', p_cual), pg_temp.id_de('cat', q.key), q.value::numeric FROM jsonb_each_text(p_que) q;
  INSERT INTO antojo.plan (id, dueno, dia, momento, nombre, comida_id, porciones)
  SELECT pg_temp.id_de('ana', p_cual || n), pg_temp.id_de('ana', 'cuenta'), p_dia, 'cena', p_cual, pg_temp.id_de('ana', p_cual), p_porciones FROM generate_series(1, p_veces) n;
$$;
CREATE FUNCTION pg_temp.armar(p_cambios JSONB DEFAULT '{}') RETURNS TEXT LANGUAGE sql AS $$
  SELECT pg_temp.dice('ana', format($q$SELECT (r ->> 'items') || ' ' || (r ->> 'a_ojo') FROM antojo.armar_lista(%L) r$q$, '{"desde": "2026-05-11", "hasta": "2026-05-17"}'::jsonb || p_cambios))
$$;
CREATE FUNCTION pg_temp.lista() RETURNS TEXT LANGUAGE sql AS $$
  SELECT string_agg(nombre || coalesce(' ' || trim_scale(gramos) || 'g', '') || coalesce(' (' || trim_scale(unidades) || ' ' || unidad || ')', '')
    || CASE WHEN cocido THEN ' cocido' ELSE '' END || coalesce(' «' || cantidad || '»', '')
    || coalesce(' comprado para ' || trim_scale(tachado_gramos), CASE WHEN tachado_en IS NOT NULL THEN ' comprado' ELSE '' END)
    || CASE WHEN quitado THEN ' quitado' ELSE '' END, ', ' ORDER BY nombre COLLATE "C")
  FROM antojo.lista_items WHERE dueno = pg_temp.id_de('ana', 'cuenta')
$$;
-- Arma la lista para un solo plato y la devuelve; después deja el plan vacío.
CREATE FUNCTION pg_temp.solo(p_que JSONB, p_rinde NUMERIC, p_veces INT, p_porciones NUMERIC DEFAULT 1) RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE v_r TEXT; v_cual TEXT := 'solo ' || gen_random_uuid();
BEGIN
  DELETE FROM antojo.plan WHERE dueno = pg_temp.id_de('ana', 'cuenta');
  PERFORM pg_temp.planear(v_cual, p_que, p_rinde, p_veces, p_porciones);
  v_r := pg_temp.armar();
  IF v_r !~ '^\d+ \d+$' THEN RETURN v_r; END IF;
  DELETE FROM antojo.plan WHERE dueno = pg_temp.id_de('ana', 'cuenta');
  RETURN pg_temp.lista();
END $$;

DO $$
BEGIN
  PERFORM pg_temp.espera('receta que rinde 4, planeada 3 veces: se compra una', pg_temp.solo('{"harina": 400}', 4, 3), 'Harina 400g');
  PERFORM pg_temp.espera('receta que rinde 4, planeada 4 veces: se compra una', pg_temp.solo('{"harina": 400}', 4, 4), 'Harina 400g');
  PERFORM pg_temp.espera('receta que rinde 4, planeada 5 veces: se compran dos', pg_temp.solo('{"harina": 400}', 4, 5), 'Harina 800g');
  PERFORM pg_temp.espera('receta que rinde 4, 3 veces de 2 porciones: se compran dos', pg_temp.solo('{"harina": 400}', 4, 3, 2), 'Harina 800g');
  PERFORM pg_temp.espera('receta que rinde 1, tres tercios: se compra una', pg_temp.solo('{"harina": 400}', 1, 3, 0.3334), 'Harina 400g');
  PERFORM pg_temp.espera('receta que rinde 50, 50 porciones y media: se compran dos', pg_temp.solo('{"harina": 400}', 50, 2, 25.25), 'Harina 800g');
  PERFORM pg_temp.espera('habitual planeada 3 veces: se compra por tres', pg_temp.solo('{"harina": 80}', NULL, 3), 'Harina 240g');
  PERFORM pg_temp.espera('habitual, una vez de 1,5: por uno y medio', pg_temp.solo('{"harina": 80}', NULL, 1, 1.5), 'Harina 120g');

  PERFORM pg_temp.espera('cocido: se compra el crudo (200 g x 1,4)', pg_temp.solo('{"pollo cocido": 200}', NULL, 1), 'Pollo 280g');
  PERFORM pg_temp.espera('cocido: se suma con el mismo en crudo', pg_temp.solo('{"pollo cocido": 200, "pollo": 100}', NULL, 1), 'Pollo 380g');
  PERFORM pg_temp.espera('cocido: por nombre, sin importar mayúsculas (100 x 0,4 + 100 x 0,5)', lower(pg_temp.solo('{"lentejas": 100, "guiso": 100}', NULL, 1)), 'lentejas secas 90g');
  PERFORM pg_temp.espera('cocido: sin dato, el peso es el cocido y lo dice', pg_temp.solo('{"pure": 200}', NULL, 1), 'Puré 200g cocido');
  -- 240 g pelada son 2 unidades; con cáscara, 360 g.
  PERFORM pg_temp.espera('cáscara: pesa más, pero son las mismas unidades', pg_temp.solo('{"banana": 240}', NULL, 1), 'Banana 360g (2 unidad)');
  -- 100 g de huevo duro son 100 de huevo sin cáscara: 2 unidades y 110 g.
  PERFORM pg_temp.espera('cáscara: también la del crudo de algo cocido', pg_temp.solo('{"huevo duro": 100}', NULL, 1), 'Huevos 110g (2 unidad)');
  PERFORM pg_temp.espera('unidades: suman las de uno y otro', pg_temp.solo('{"huevo duro": 100, "huevo": 25}', NULL, 1), 'Huevos 137.5g (2.5 unidad)');
  PERFORM pg_temp.espera('lo que no se compra no va', pg_temp.solo('{"agua": 500, "harina": 80}', NULL, 1), 'Harina 80g');
  PERFORM pg_temp.espera('una pizca no rompe la lista', pg_temp.solo('{"harina": 0.001}', NULL, 1), 'Harina 0.01g');
  PERFORM pg_temp.solo('{"harina": 80, "pollo cocido": 100}', NULL, 1);
  PERFORM pg_temp.espera('el rubro sale del alimento; sin dato, otros', (SELECT string_agg(nombre || ' ' || rubro, ', ' ORDER BY nombre) FROM antojo.lista_items WHERE dueno = pg_temp.id_de('ana', 'cuenta')), 'Harina otros, Pollo carniceria');
  PERFORM pg_temp.espera('sin nada planeado, la lista queda vacía', pg_temp.armar() || ' ' || coalesce(pg_temp.lista(), 'nada'), '0 0 nada');
END $$;

-- Qué planeadas cuentan.
DO $$
DECLARE c_ana UUID := pg_temp.id_de('ana', 'cuenta');
BEGIN
  PERFORM pg_temp.planear('cuenta', '{"harina": 1}');
  PERFORM pg_temp.planear('salteada', '{"harina": 10}');
  PERFORM pg_temp.planear('registrada', '{"harina": 100}');
  PERFORM pg_temp.planear('de tanda', '{"harina": 1000}');
  PERFORM pg_temp.planear('antes', '{"harina": 10000}', p_dia => '2026-05-10');
  PERFORM pg_temp.planear('despues', '{"harina": 20000}', p_dia => '2026-05-18');
  PERFORM pg_temp.planear('primer dia', '{"harina": 2}', p_dia => '2026-05-11');
  PERFORM pg_temp.planear('ultimo dia', '{"harina": 4}', p_dia => '2026-05-17');
  INSERT INTO antojo.plan (dueno, dia, momento, nombre, salteada) VALUES (c_ana, '2026-05-12', 'cena', 'A ojo', false), (c_ana, '2026-05-12', 'cena', 'A ojo salteada', true);
  INSERT INTO antojo.plan (dueno, dia, momento, nombre, comida_id) VALUES (pg_temp.id_de('beto', 'cuenta'), '2026-05-12', 'cena', 'De beto', NULL);
  PERFORM pg_temp.espera('cuentan: antes de resolver, todas las de esos días', pg_temp.armar() || ' ' || pg_temp.lista(), '1 1 Harina 1117g');
  PERFORM pg_temp.cambiar('salteada1', 'salteada = true');
  PERFORM pg_temp.espera('cuentan: la salteada no', pg_temp.armar() || ' ' || pg_temp.lista(), '1 1 Harina 1107g');
  PERFORM pg_temp.comer('ya', 'media', 1, jsonb_build_object('plan_id', pg_temp.id_de('ana', 'registrada1')));
  PERFORM pg_temp.espera('cuentan: la registrada no', pg_temp.armar() || ' ' || pg_temp.lista(), '1 1 Harina 1007g');
  PERFORM pg_temp.cambiar('de tanda1', format('tanda_id = %L', pg_temp.id_de('tanda', 'media')));
  PERFORM pg_temp.espera('cuentan: la que sale de una tanda no', pg_temp.armar() || ' ' || pg_temp.lista(), '1 1 Harina 7g');
  DELETE FROM antojo.comidas WHERE id = pg_temp.id_de('ana', 'de tanda');
  PERFORM pg_temp.espera('cuentan: ni como a ojo si se borró su receta', pg_temp.armar(), '1 1');
  PERFORM pg_temp.espera('rango: al revés no', pg_temp.armar('{"hasta": "2026-05-10"}'), '23514');
  PERFORM pg_temp.espera('rango: más de un mes no', pg_temp.armar('{"hasta": "2026-06-12"}'), '23514');
  PERFORM pg_temp.espera('rango: sin fechas no', pg_temp.armar('{"hasta": null}'), '23502');
  PERFORM pg_temp.espera('rango: queda el último bueno', (SELECT desde || ' ' || hasta FROM antojo.listas WHERE dueno = c_ana), '2026-05-11 2026-05-17');
END $$;

-- Lo planeado de una tanda que ya no alcanza. Una vez rinde 4 y lleva 400 g.
DO $$
DECLARE v_tanda UUID := pg_temp.id_de('tanda', 'corta');
BEGIN
  DELETE FROM antojo.plan WHERE dueno = pg_temp.id_de('ana', 'cuenta');
  PERFORM pg_temp.planear('corta', '{"harina": 400}', 4, 2, p_dia => '2026-05-12');
  INSERT INTO antojo.plan (id, dueno, dia, momento, nombre, comida_id) SELECT pg_temp.id_de('ana', 'corta' || d), pg_temp.id_de('ana', 'cuenta'), d::date, 'cena', 'corta', pg_temp.id_de('ana', 'corta')
  FROM unnest(ARRAY['2026-05-13', '2026-05-18']) d;
  PERFORM pg_temp.cocinar('corta', jsonb_build_object('comida_id', pg_temp.id_de('ana', 'corta'), 'plan_ids', (SELECT jsonb_agg(id) FROM antojo.plan WHERE nombre = 'corta' AND dueno = pg_temp.id_de('ana', 'cuenta'))));
  PERFORM pg_temp.espera('tanda corta: mientras alcanza no se compra', pg_temp.armar() || ' ' || coalesce(pg_temp.lista(), 'nada'), '0 0 nada');
  PERFORM pg_temp.descartar('corta', 2);
  PERFORM pg_temp.espera('tanda corta: quedan 2 para 3 de esos días, se compra otra', pg_temp.armar() || ' ' || pg_temp.lista(), '1 0 Harina 400g');
  PERFORM pg_temp.espera('tanda corta: las primeras en la fecha se la llevan', pg_temp.armar('{"hasta": "2026-05-12"}') || ' ' || coalesce(pg_temp.lista(), 'nada'), '0 0 nada');
  PERFORM pg_temp.espera('tanda corta: lo de antes de esos días también la gasta', pg_temp.armar('{"desde": "2026-05-13", "hoy": "2026-05-12"}') || ' ' || pg_temp.lista(), '1 0 Harina 400g');
  PERFORM pg_temp.espera('tanda corta: lo que ya pasó y quedó sin resolver, no', pg_temp.armar('{"desde": "2026-05-13", "hoy": "2026-05-13"}') || ' ' || coalesce(pg_temp.lista(), 'nada'), '0 0 nada');
  PERFORM pg_temp.comer('de corta', 'corta', 1, jsonb_build_object('plan_id', pg_temp.id_de('ana', 'corta1')));
  PERFORM pg_temp.espera('tanda corta: lo registrado descuenta una sola vez', pg_temp.armar() || ' ' || pg_temp.lista(), '1 0 Harina 400g');
  -- Una habitual se compra por lo que falta: 2 porciones planeadas de 100 g, queda media.
  PERFORM pg_temp.planear('corta hab', '{"pollo": 100}', p_porciones => 2);
  PERFORM pg_temp.cocinar('corta hab', jsonb_build_object('comida_id', pg_temp.id_de('ana', 'corta hab'), 'porciones', 0.5, 'plan_ids', jsonb_build_array(pg_temp.id_de('ana', 'corta hab1'))));
  PERFORM pg_temp.espera('tanda corta: de una habitual, solo lo que falta', pg_temp.armar() || ' ' || pg_temp.lista(), '2 0 Harina 400g, Pollo 150g');
  DELETE FROM antojo.comidas WHERE id = pg_temp.id_de('ana', 'corta');
  PERFORM pg_temp.espera('tanda corta: sin la receta, la que falta se avisa', pg_temp.armar() || ' ' || pg_temp.lista(), '1 1 Pollo 150g');
END $$;

-- Rearmar.
CREATE FUNCTION pg_temp.en_la_lista(p_nombre TEXT, p_que TEXT) RETURNS TEXT LANGUAGE sql AS
  $$ SELECT pg_temp.como('ana', format('UPDATE antojo.lista_items SET %s WHERE nombre = %L', p_que, p_nombre)) $$;
-- El catálogo solo cambia por migración: se borra sin pasar por la API. Antes se saca de las comidas, que también lo traban.
CREATE FUNCTION pg_temp.borrar_pollo() RETURNS TEXT LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM antojo.ingredientes WHERE alimento_id = pg_temp.id_de('cat', 'pollo');
  DELETE FROM antojo.alimentos WHERE id = pg_temp.id_de('cat', 'pollo');
  SET CONSTRAINTS ALL IMMEDIATE;
  RETURN 'borrado';
EXCEPTION WHEN foreign_key_violation THEN
  RETURN SQLSTATE;
END $$;
-- Todo menos updated_at, que cambia siempre.
CREATE FUNCTION pg_temp.foto() RETURNS TEXT LANGUAGE sql AS
  $$ SELECT string_agg((to_jsonb(i) - 'updated_at')::text, ',' ORDER BY i.id) FROM antojo.lista_items i WHERE i.dueno = pg_temp.id_de('ana', 'cuenta') $$;

DO $$
DECLARE v_foto TEXT; v_id UUID;
BEGIN
  DELETE FROM antojo.plan WHERE dueno = pg_temp.id_de('ana', 'cuenta');
  PERFORM pg_temp.planear('semana', '{"harina": 300, "pollo": 200, "banana": 120, "pure": 50, "huevo": 50}');
  PERFORM pg_temp.armar();
  PERFORM pg_temp.espera('rearmar: la primera', pg_temp.lista(), 'Banana 180g (1 unidad), Harina 300g, Huevos 55g (1 unidad), Pollo 200g, Puré 50g cocido');
  SELECT id INTO v_id FROM antojo.lista_items WHERE dueno = pg_temp.id_de('ana', 'cuenta') AND nombre = 'Harina';
  v_foto := pg_temp.foto();
  PERFORM pg_temp.espera('rearmar: dos veces seguidas', pg_temp.armar(), '5 0');
  PERFORM pg_temp.espera('rearmar: da lo mismo, con los mismos id', (pg_temp.foto() = v_foto)::text, 'true');

  PERFORM pg_temp.espera('rearmar: se tacha', pg_temp.en_la_lista('Harina', 'tachado_en = now(), tachado_gramos = 300'), '1');
  PERFORM pg_temp.en_la_lista('Huevos', 'tachado_en = now(), tachado_gramos = 55');
  PERFORM pg_temp.espera('rearmar: se quita', pg_temp.en_la_lista('Pollo', 'quitado = true'), '1');
  PERFORM pg_temp.espera('rearmar: se corrige la cantidad', pg_temp.en_la_lista('Banana', $q$cantidad = '6 chicas'$q$), '1');
  PERFORM pg_temp.espera('rearmar: se agregan a mano', pg_temp.como('ana', $q$INSERT INTO antojo.lista_items (origen, nombre, tachado_en) VALUES ('mano', 'Velas', NULL), ('mano', 'Yerba', now())$q$), '2');
  PERFORM pg_temp.espera('rearmar: a mano sin gramos calculados', pg_temp.como('ana', $q$INSERT INTO antojo.lista_items (origen, nombre, gramos) VALUES ('mano', 'x', 5)$q$), '23514');
  -- Cambia el plan: más harina, pollo y banana; ni puré ni huevo.
  PERFORM pg_temp.planear('semana', '{"harina": 500, "pollo": 250, "banana": 240}', NULL, 0);
  PERFORM pg_temp.espera('rearmar: con el plan cambiado', pg_temp.armar(), '3 0');
  PERFORM pg_temp.espera('rearmar: conserva lo tachado, lo de a mano, lo quitado y lo corregido, y saca lo que no hace falta', pg_temp.lista(),
    'Banana 360g (2 unidad) «6 chicas», Harina 500g comprado para 300, Huevos 55g (1 unidad) comprado para 55, Pollo 250g quitado, Velas, Yerba comprado');
  PERFORM pg_temp.espera('rearmar: es el mismo ítem', (SELECT id::text FROM antojo.lista_items WHERE dueno = pg_temp.id_de('ana', 'cuenta') AND nombre = 'Harina'), v_id::text);

  -- La semana siguiente: lo comprado era para días que ya pasaron.
  PERFORM pg_temp.planear('siguiente', '{"harina": 300, "pollo": 200, "banana": 120}', p_dia => '2026-05-18');
  PERFORM pg_temp.en_la_lista('Banana', 'tachado_en = now(), tachado_gramos = 360');
  PERFORM pg_temp.espera('otros días: si se pisan con los de antes, lo tachado sigue', pg_temp.armar('{"desde": "2026-05-17", "hasta": "2026-05-23"}') || ' ' || pg_temp.lista(),
    '3 0 Banana 180g (1 unidad) «6 chicas» comprado para 360, Harina 300g comprado para 300, Huevos 55g (1 unidad) comprado para 55, Pollo 200g quitado, Velas, Yerba comprado');
  PERFORM pg_temp.armar();
  PERFORM pg_temp.espera('otros días: lo tachado para los que ya pasaron hay que comprarlo de nuevo', pg_temp.armar('{"desde": "2026-05-18", "hasta": "2026-05-24"}') || ' ' || pg_temp.lista(),
    '3 0 Banana 180g (1 unidad) «6 chicas», Harina 300g, Pollo 200g quitado, Velas, Yerba comprado');
  DELETE FROM antojo.plan WHERE id = pg_temp.id_de('ana', 'siguiente1');

  PERFORM pg_temp.espera('nueva: se arma', pg_temp.armar('{"nueva": true}'), '3 0');
  PERFORM pg_temp.espera('nueva: de cero, salvo lo de a mano que no se compró', pg_temp.lista(), 'Banana 360g (2 unidad), Harina 500g, Pollo 250g, Velas');
  PERFORM pg_temp.espera('nueva: repetirla da lo mismo', pg_temp.armar('{"nueva": true}') || ' ' || pg_temp.lista(), '3 0 Banana 360g (2 unidad), Harina 500g, Pollo 250g, Velas');
  PERFORM pg_temp.espera('catálogo: el crudo que se compra por otro no se borra', pg_temp.borrar_pollo(), '23503');
END $$;

SELECT CASE WHEN bien THEN 'ok' ELSE 'FALLA' END || ' · ' || caso FROM resultados ORDER BY n;
DO $$
DECLARE v_mal INT := (SELECT count(*) FROM resultados WHERE NOT bien); v_total INT := (SELECT count(*) FROM resultados);
BEGIN
  IF v_mal > 0 THEN RAISE EXCEPTION 'cocina: fallaron % de %', v_mal, v_total; END IF;
  RAISE NOTICE 'cocina: % comprobaciones, todas bien', v_total;
END $$;
ROLLBACK;
