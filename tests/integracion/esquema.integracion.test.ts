// @vitest-environment node
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { createClient } from '@supabase/supabase-js'
import { beforeAll, describe, expect, it } from 'vitest'
import { comandoDocker } from '../../tools/scripts/stack-local.mjs'

/**
 * El esquema `antojo` contra la base local compartida de guarnold-id (`npm run db:compartido` en ese repo).
 *
 *   INTEGRACION=1 npx vitest run tests/integracion
 *
 * Sin `INTEGRACION=1` se saltea. Con la variable y la base apagada, falla. No deja datos: los SQL terminan en ROLLBACK
 * y por la API solo se lee.
 */
const ACTIVO = process.env.INTEGRACION === '1'
const RAIZ = path.resolve(import.meta.dirname, '..', '..')
const CONTENEDOR_DB = process.env.STACK_CONTENEDOR_DB ?? 'supabase_db_guarnold-id'

/**
 * Corre una prueba de `supabase/tests/`. `mutacion` se ejecuta dentro de la misma transacción, que se deshace. Con una foto
 * fija de la base: `flujo.integracion` escribe a la vez con otra cuenta, y acá se cuenta que lo ajeno no cambie.
 */
function correrSql(archivo: string, mutacion = '') {
  const sql = readFileSync(path.join(RAIZ, 'supabase', 'tests', archivo), 'utf8')
  const conMutacion = sql.replace(
    /^BEGIN;$/m,
    () => `BEGIN ISOLATION LEVEL REPEATABLE READ;\n${mutacion}`
  )
  const [comando, args] = comandoDocker(
    ['exec', '-i', CONTENEDOR_DB].concat(
      'psql -X -q -U postgres -d postgres -v ON_ERROR_STOP=1 -f -'.split(' ')
    )
  )
  const r = spawnSync(comando, args, { input: conMutacion, encoding: 'utf8' })
  return {
    codigo: r.status,
    error: r.stderr,
    fallas: r.stdout.split(/\r?\n/).filter((l) => l.startsWith('FALLA')),
    bien: r.stdout.split(/\r?\n/).filter((l) => l.startsWith('ok')).length,
  }
}

describe.skipIf(!ACTIVO)('permisos y funciones en la base', { timeout: 60_000 }, () => {
  it.each([
    ['permisos.sql', 490],
    ['registro.sql', 123],
    ['cocina.sql', 165],
  ])('%s', (archivo, minimo) => {
    const r = correrSql(archivo)
    expect(r.fallas).toEqual([])
    expect(r.codigo, r.error).toBe(0)
    expect(r.bien).toBeGreaterThanOrEqual(minimo)
  })
})

/** Cambia un pedazo de una función de `antojo`. Si ya no está tal cual, la base contesta con error y no falla el caso esperado. */
const cambiarFuncion = (firma: string, antes: string, despues: string) => `DO $mutar$
DECLARE v_def TEXT := pg_get_functiondef('antojo.${firma}'::regprocedure);
BEGIN
  IF strpos(v_def, $a$${antes}$a$) = 0 THEN RAISE EXCEPTION 'la mutación no encontró qué cambiar'; END IF;
  EXECUTE replace(v_def, $a$${antes}$a$, $d$${despues}$d$);
END $mutar$;`

/** Si se quita una protección, la prueba que la cubre tiene que fallar. */
const MUTACIONES: [nombre: string, archivo: string, sql: string, falla: string][] = [
  [
    'alimentos: se leen los de cualquiera',
    'permisos.sql',
    'ALTER POLICY alimentos_select ON antojo.alimentos USING (true);',
    'alimentos: otra persona no lee lo de ana',
  ],
  [
    'ingredientes: sin controlar de quién es el alimento',
    'permisos.sql',
    "ALTER POLICY ingredientes_insert ON antojo.ingredientes WITH CHECK (dueno = auth.uid() AND plataforma.has_app_access('antojo'));",
    'ingredientes: no acepta un alimento ajeno',
  ],
  [
    'sin exigir el segundo paso',
    'permisos.sql',
    "CREATE OR REPLACE FUNCTION antojo.mfa_cumplido() RETURNS BOOLEAN LANGUAGE sql STABLE SET search_path = '' AS 'SELECT true';",
    'registros: con TOTP y sesión aal1 no lee nada',
  ],
  [
    'sin exigir el consentimiento',
    'permisos.sql',
    "CREATE OR REPLACE FUNCTION antojo.consintio() RETURNS BOOLEAN LANGUAGE sql STABLE SET search_path = '' AS 'SELECT true';",
    'sensaciones: sin consentimiento no escribe',
  ],
  [
    'eventos: se leen los de cualquiera',
    'permisos.sql',
    'ALTER POLICY eventos_select ON antojo.eventos USING (true);',
    'eventos: otra persona no lee lo de ana',
  ],
  [
    'plan: se borra el de cualquiera',
    'permisos.sql',
    // Un DELETE con filtro también necesita leer la fila.
    'ALTER POLICY plan_select ON antojo.plan USING (true); ALTER POLICY plan_delete ON antojo.plan USING (true);',
    'plan: otra persona no borra lo de ana',
  ],
  [
    'plan: sin controlar de quién es el evento',
    'permisos.sql',
    "ALTER POLICY plan_update ON antojo.plan WITH CHECK (dueno = auth.uid() AND plataforma.has_app_access('antojo'));",
    'plan: no se ata a un evento ajeno',
  ],
  [
    'registros: sin controlar de quién es el plan',
    'permisos.sql',
    "ALTER POLICY registros_update ON antojo.registros WITH CHECK (dueno = auth.uid() AND plataforma.has_app_access('antojo'));",
    'registros: no se atan a un plan ajeno',
  ],
  [
    'claves de IA: se leen las de cualquiera',
    'permisos.sql',
    'ALTER POLICY claves_ia_select ON antojo.claves_ia USING (true);',
    'claves_ia: otra persona no lee lo de ana',
  ],
  [
    'modelos de IA: se borran los de cualquiera',
    'permisos.sql',
    'ALTER POLICY modelos_ia_select ON antojo.modelos_ia USING (true); ALTER POLICY modelos_ia_delete ON antojo.modelos_ia USING (true);',
    'modelos_ia: otra persona no borra lo de ana',
  ],
  [
    'elegir un modelo no controla de quién es',
    'permisos.sql',
    "CREATE OR REPLACE FUNCTION antojo.elegir_modelo_ia(p_id UUID) RETURNS VOID LANGUAGE sql SET search_path = '' AS 'SELECT NULL';",
    'elegir_modelo_ia: no elige el de otra persona',
  ],
  [
    'una clave entra sin cifrar',
    'registro.sql',
    'ALTER TABLE antojo.claves_ia DROP CONSTRAINT claves_ia_cifrada_check;',
    'clave: sin cifrar no entra',
  ],
  [
    'sigue valiendo el consentimiento anterior',
    'permisos.sql',
    "CREATE OR REPLACE FUNCTION antojo.consintio() RETURNS BOOLEAN LANGUAGE sql STABLE SET search_path = '' AS 'SELECT EXISTS (SELECT 1 FROM antojo.preferencias p WHERE p.dueno = auth.uid() AND p.consentimiento_version >= 1)';",
    'consentimiento: con la anterior no escribe',
  ],
  [
    'una planeada admite varios registros',
    'registro.sql',
    'DROP INDEX antojo.registros_plan_unico;',
    'plan: tampoco por fuera de la función',
  ],
  [
    'la calidad del encuentro vale en cualquier evento',
    'registro.sql',
    'ALTER TABLE antojo.eventos DROP CONSTRAINT eventos_encuentro_segun_tipo;',
    'evento: calidad del encuentro solo si corresponde',
  ],
  [
    'el día corta a la medianoche',
    'registro.sql',
    "CREATE OR REPLACE FUNCTION antojo.dia_logico(p_instante TIMESTAMPTZ, p_zona TEXT) RETURNS DATE LANGUAGE sql IMMUTABLE SET search_path = '' AS 'SELECT (p_instante AT TIME ZONE p_zona)::date';",
    'día: 03:59 es del anterior',
  ],
  [
    'tandas: se leen las de cualquiera',
    'permisos.sql',
    'ALTER POLICY tandas_select ON antojo.tandas USING (true);',
    'tandas: otra persona no lee lo de ana',
  ],
  [
    'tandas: sin controlar de quién es la comida',
    'permisos.sql',
    "ALTER POLICY tandas_update ON antojo.tandas WITH CHECK (dueno = auth.uid() AND plataforma.has_app_access('antojo'));",
    'tandas: no se atan a una comida ajena',
  ],
  [
    'ítems de tanda: sin controlar de quién es la tanda',
    'permisos.sql',
    "ALTER POLICY tanda_items_insert ON antojo.tanda_items WITH CHECK (dueno = auth.uid() AND plataforma.has_app_access('antojo'));",
    'tanda_items: no se agregan a una tanda ajena',
  ],
  [
    'plan: sin controlar de quién es la tanda',
    'permisos.sql',
    "ALTER POLICY plan_update ON antojo.plan WITH CHECK (dueno = auth.uid() AND plataforma.has_app_access('antojo'));",
    'plan: no sale de una tanda ajena',
  ],
  [
    'lista: se modifica la de cualquiera',
    'permisos.sql',
    'ALTER POLICY lista_items_select ON antojo.lista_items USING (true); ALTER POLICY lista_items_update ON antojo.lista_items USING (true) WITH CHECK (true);',
    'lista_items: otra persona no modifica lo de ana',
  ],
  [
    'listas: se leen las de cualquiera',
    'permisos.sql',
    'ALTER POLICY listas_select ON antojo.listas USING (true);',
    'listas: otra persona no lee lo de ana',
  ],
  [
    'un alimento propio puede apuntar a otro para comprar',
    'permisos.sql',
    'ALTER TABLE antojo.alimentos DROP CONSTRAINT alimentos_compra;',
    'alimentos: uno propio no apunta a otro para comprar',
  ],
  [
    'se registra más de lo que hay',
    'cocina.sql',
    'DROP TRIGGER controlar_porciones ON antojo.registros;',
    'tope: queda media y se pide una',
  ],
  [
    'se descarta lo que ya se comió',
    'cocina.sql',
    'DROP TRIGGER controlar_porciones ON antojo.tandas;',
    'descartar: más de las que quedan no',
  ],
  [
    'cambiar el plato no suelta la tanda',
    'cocina.sql',
    'DROP TRIGGER soltar_tanda ON antojo.plan;',
    'plan: una app de antes la cambia por otro plato',
  ],
  [
    'un reintento no se reconoce antes de mirar la tanda',
    'cocina.sql',
    cambiarFuncion(
      'registrar_comida(jsonb)',
      'WHERE r.id = v_id;\n  IF FOUND',
      'WHERE false;\n  IF FOUND'
    ),
    'reintento: registrar, con la tanda borrada',
  ],
  [
    'corregir los ítems devuelve la porción a la tanda',
    'cocina.sql',
    cambiarFuncion('reemplazar_registro(uuid[],jsonb)', "NOT p ? 'tanda_id'", 'false'),
    'corregir: y la porción sigue descontada',
  ],
  [
    'una app de antes convierte la receta en habitual',
    'cocina.sql',
    cambiarFuncion('guardar_comida(jsonb)', "CASE WHEN p ? 'rinde' THEN", 'CASE WHEN true THEN'),
    'receta: y sigue siendo receta',
  ],
  [
    'cocinar se lleva lo planeado de otro plato',
    'cocina.sql',
    cambiarFuncion('cocinar(jsonb)', 'AND pl.comida_id = v_comida.id', ''),
    'plan: no las de otro plato',
  ],
  [
    'la receta se compra por porción y no entera',
    'cocina.sql',
    cambiarFuncion(
      'armar_lista(jsonb)',
      'greatest(1, ceil((u.porciones - 0.01) / c.rinde))',
      'u.porciones / c.rinde'
    ),
    'receta que rinde 4, planeada 3 veces',
  ],
  [
    'rearmar la lista pierde lo tachado',
    'cocina.sql',
    cambiarFuncion(
      'armar_lista(jsonb)',
      "i.origen = 'plan' AND i.tachado_en IS NULL",
      "i.origen = 'plan'"
    ),
    'rearmar: conserva lo tachado',
  ],
  [
    'rearmar la lista trae de vuelta lo quitado',
    'cocina.sql',
    cambiarFuncion(
      'armar_lista(jsonb)',
      'cocido = excluded.cocido',
      'cocido = excluded.cocido, quitado = false'
    ),
    'rearmar: conserva lo tachado',
  ],
  [
    'se compra lo que sale de una tanda',
    'cocina.sql',
    cambiarFuncion(
      'armar_lista(jsonb)',
      'CASE WHEN pl.tanda_id IS NULL THEN',
      'CASE WHEN true THEN'
    ),
    'cuentan: la que sale de una tanda no',
  ],
  [
    'lo de una tanda que no alcanza no se compra',
    'cocina.sql',
    cambiarFuncion(
      'armar_lista(jsonb)',
      'n.tanda_id IS NULL OR n.falta > 0.01',
      'n.tanda_id IS NULL'
    ),
    'tanda corta: quedan 2 para 3',
  ],
  [
    'lo comprado para otros días sigue tachado',
    'cocina.sql',
    cambiarFuncion('armar_lista(jsonb)', 'v_hasta_antes < v_desde', 'false'),
    'otros días: lo tachado para los que ya pasaron',
  ],
  [
    'una app de antes registra la receta entera como una porción',
    'cocina.sql',
    cambiarFuncion(
      'registrar_comida(jsonb)',
      "coalesce((p ->> 'por_porcion')::boolean, false)",
      'true'
    ),
    'app de antes: una receta entera no entra',
  ],
]

describe.skipIf(!ACTIVO)('las pruebas detectan una protección quitada', { timeout: 60_000 }, () => {
  it.each(MUTACIONES)('%s', (_nombre, archivo, sql, falla) => {
    const r = correrSql(archivo, sql)
    expect(r.codigo).not.toBe(0)
    expect(
      r.fallas.some((f) => f.includes(falla)),
      r.error
    ).toBe(true)
  })
})

interface EntornoCompartido {
  URL_LOCAL: string
  ANON: string
  USUARIOS_DEMO: Record<'dev' | 'superadmin' | 'sinAcceso', { email: string; clave: string }>
}

describe.skipIf(!ACTIVO)('por la API, con sesiones reales', () => {
  let entorno: EntornoCompartido

  beforeAll(async () => {
    const archivo = path.resolve(RAIZ, '..', 'guarnold-id', 'tools', 'local', 'entorno.mjs')
    if (!existsSync(archivo)) throw new Error('Hace falta el repo guarnold-id al lado de este')
    entorno = (await import(/* @vite-ignore */ pathToFileURL(archivo).href)) as EntornoCompartido
  })

  const cliente = () =>
    createClient(entorno.URL_LOCAL, entorno.ANON, {
      db: { schema: 'antojo' },
      auth: { persistSession: false, autoRefreshToken: false },
    })

  async function entrar(quien: keyof EntornoCompartido['USUARIOS_DEMO']) {
    const c = cliente()
    const { email, clave } = entorno.USUARIOS_DEMO[quien]
    const { error } = await c.auth.signInWithPassword({ email, password: clave })
    expect(error).toBeNull()
    return c
  }

  it('con acceso: tengo_acceso es true y puede usar la app', async () => {
    const c = await entrar('dev')
    expect((await c.rpc('tengo_acceso')).data).toBe(true)
    expect((await c.rpc('puede_usar')).data).toBe(true)
    expect((await c.from('alimentos').select('id').limit(1)).error).toBeNull()
  })

  it('con TOTP y solo la contraseña: tiene acceso, pero no puede usarla', async () => {
    const c = await entrar('superadmin')
    expect((await c.rpc('tengo_acceso')).data).toBe(true)
    expect((await c.rpc('puede_usar')).data).toBe(false)
    expect((await c.from('alimentos').select('id')).data).toEqual([])
  })

  it('sin acceso: tengo_acceso es false y no lee ni el catálogo', async () => {
    const c = await entrar('sinAcceso')
    expect((await c.rpc('tengo_acceso')).data).toBe(false)
    expect((await c.from('alimentos').select('id')).data).toEqual([])
  })

  it('sin sesión: la base rechaza', async () => {
    expect((await cliente().from('alimentos').select('id')).error?.code).toBe('42501')
    expect((await cliente().rpc('tengo_acceso')).error?.code).toBe('42501')
  })
})
