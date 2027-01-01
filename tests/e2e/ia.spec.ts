import {
  anota,
  CLAVE_DE_MENTIRA,
  MODELO,
  numerosDe,
  proveedorQueAnda,
  type Proveedor,
} from '../apoyo/functions-de-ia'
import { filasDe, sql } from './apoyo/cuentas'
import { servirFunctionsDeIA } from './apoyo/ia'
import {
  abrirRegistrar,
  agregarModelo,
  ARROZ,
  cargarClave,
  configurarIA,
  consentir,
  crearAlimento,
  datoDelResumen,
  empezar,
  entrar,
  expectSinDesborde,
  irA,
  LENTEJAS,
  registrado,
  titulo,
} from './apoyo/pasos'
import { expect, test } from './apoyo/prueba'

/**
 * La carga por texto. Las functions son las de verdad, contra la base local; el proveedor de IA es de mentira
 * (`tests/apoyo/functions-de-ia.ts`).
 */

const TEXTO = 'dos huevos duros, un plato de arroz y una croqueta de la abuela'

/** Entiende el huevo y el arroz, no la croqueta, y manda unas calorías que nadie le pidió. */
const entiendeCasiTodo: Proveedor = (pedido) =>
  anota([
    {
      fragmento: 'dos huevos duros',
      ...numerosDe(pedido, 'Huevo duro', 'unidad'),
      cantidad: 2,
      kcal: 98765,
    },
    { fragmento: 'un plato de arroz', ...numerosDe(pedido, ARROZ, 'plato'), cantidad: 1 },
    { fragmento: 'una croqueta de la abuela', alimento: 99999, cantidad: 1 },
  ])

test('quien aceptó el consentimiento anterior lee el nuevo antes de seguir', async ({
  page,
  cuenta,
}) => {
  await empezar(page, cuenta)
  sql(`UPDATE antojo.preferencias SET consentimiento_version = 1 WHERE dueno = '${cuenta.id}';`)
  await page.goto('/')
  await expect(titulo(page, 'Antes de empezar')).toBeVisible()
  await expect(page.getByText('La carga por texto usa una IA externa')).toBeVisible()
  await expect(page.getByText(/se manda al proveedor de IA que configuraste/)).toBeVisible()
  await consentir(page)
  expect(
    sql(`SELECT consentimiento_version FROM antojo.preferencias WHERE dueno = '${cuenta.id}';`)
  ).toEqual(['2'])
})

test('sin configurar, «Escribir» lo explica y lleva a Ajustes', async ({ page, cuenta }) => {
  const pedidos = await servirFunctionsDeIA(page)
  await empezar(page, cuenta)
  const hoja = await abrirRegistrar(page, 'Escribir')
  await expect(hoja.getByText(/Cargá tu clave de un proveedor y un modelo/)).toBeVisible()
  await expect(hoja.getByLabel('Qué comiste')).toHaveCount(0)
  await hoja.getByRole('button', { name: 'Configurar en Ajustes' }).click()
  await expect(titulo(page, 'IA para cargar comidas')).toBeVisible()
  await expect(page.getByText('Sin clave')).toHaveCount(4)
  expect(pedidos).toEqual([])
})

test('cargar, reemplazar y borrar una clave', async ({ page, cuenta }) => {
  await servirFunctionsDeIA(page)
  await empezar(page, cuenta)
  await page.goto('/ajustes/ia')
  const guardada = () =>
    sql(`SELECT cifrada, pista FROM antojo.claves_ia WHERE dueno = '${cuenta.id}';`)

  await cargarClave(page, 'Grok', 'corta')
  await expect(page.getByText('Es muy corta: copiala entera.')).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click()

  await cargarClave(page, 'Grok', CLAVE_DE_MENTIRA)
  await expect(page.getByText('Termina en wxyz')).toBeVisible()
  const [primera, ...otras] = guardada()
  expect(otras).toEqual([])
  expect(primera).toMatch(/^v1\.[\w-]+\.[\w-]+\|wxyz$/)
  expect(primera).not.toContain(CLAVE_DE_MENTIRA)

  await cargarClave(page, 'Grok', `${CLAVE_DE_MENTIRA}-abcd`)
  await expect(page.getByText('Termina en abcd')).toBeVisible()
  expect(guardada()).toHaveLength(1)
  expect(guardada()[0]).not.toBe(primera)

  // No quedó en la página ni en el navegador, tampoco al recargar.
  await page.reload()
  await expect(page.getByText('Termina en abcd')).toBeVisible()
  const alcanzable = await page.evaluate(
    () =>
      document.documentElement.outerHTML +
      JSON.stringify({ ...localStorage }) +
      JSON.stringify({ ...sessionStorage })
  )
  expect(alcanzable).not.toContain(CLAVE_DE_MENTIRA)

  await page.getByRole('button', { name: 'Borrar la clave de Grok' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Borrar' }).click()
  await expect(page.getByText('Sin clave')).toHaveCount(4)
  expect(filasDe(cuenta).claves_ia).toBe(0)
})

test('agregar, probar, elegir y quitar modelos', async ({ page, cuenta }) => {
  const pedidos = await servirFunctionsDeIA(page)
  await empezar(page, cuenta)
  await configurarIA(page)
  const elegido = () =>
    sql(`SELECT modelo FROM antojo.modelos_ia WHERE dueno = '${cuenta.id}' AND predeterminado;`)
  await expect.poll(elegido).toEqual([MODELO])

  await page.getByRole('button', { name: `Probar ${MODELO}` }).click()
  await expect(page.getByText('Funciona.')).toBeVisible()
  expect(pedidos).toHaveLength(1)
  expect(pedidos[0].cabeceras.get('x-api-key')).toBe(CLAVE_DE_MENTIRA)
  expect(
    sql(
      `SELECT count(*) FROM antojo.modelos_ia WHERE dueno = '${cuenta.id}' AND probado_en > now() - interval '5 minutes';`
    )
  ).toEqual(['1'])
  await page.reload()
  await expect(page.getByText(/^Probado el /)).toBeVisible()

  await agregarModelo(page, 'OpenRouter', 'empresa/otro-modelo', 'El otro')
  await expect(page.getByText('Falta tu clave de OpenRouter.')).toBeVisible()
  await expect(page.getByRole('radio', { name: MODELO })).toBeChecked()
  await page.getByRole('radio', { name: 'El otro' }).click()
  await expect.poll(elegido).toEqual(['empresa/otro-modelo'])

  await page.getByRole('button', { name: 'Quitar El otro' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Quitar' }).click()
  await expect(page.getByText('Elegí cuál usar.')).toBeVisible()
  expect(filasDe(cuenta).modelos_ia).toBe(1)
  expect(elegido()).toEqual([])
})

test('escribir, corregir y registrar', async ({ page, cuenta }) => {
  await empezar(page, cuenta)
  await crearAlimento(page, 'Croqueta secreta')
  await servirFunctionsDeIA(page)
  await configurarIA(page)
  const pedidos = await servirFunctionsDeIA(page, entiendeCasiTodo)
  await irA(page, 'Hoy')
  const hoja = await abrirRegistrar(page, 'Escribir')
  await hoja.getByLabel('Qué comiste').fill(TEXTO)
  await hoja.getByRole('button', { name: 'Interpretar' }).click()

  await expect(hoja.getByRole('heading', { name: 'Esto entendimos' })).toBeVisible()
  const lista = hoja.getByRole('list', { name: 'Lo que se entendió' })
  await expect(lista.getByRole('listitem')).toHaveCount(3)
  await expect(hoja.getByLabel('Cantidad de Huevo duro')).toHaveValue('2')
  await expect(hoja.getByText('98765')).toHaveCount(0)
  // Lo que salió: el texto y el catálogo común. Nada de la persona.
  expect(pedidos).toHaveLength(1)
  expect(pedidos[0].cuerpo).toContain('croqueta de la abuela')
  for (const suyo of ['Croqueta secreta', cuenta.email, cuenta.id]) {
    expect(pedidos[0].cuerpo).not.toContain(suyo)
  }

  // Con algo sin resolver no se registra, y nada se guardó todavía.
  const registrar = hoja.getByRole('button', { name: 'Registrar', exact: true })
  await registrar.click()
  await expect(hoja.getByText(/Falta resolver «una croqueta de la abuela»/)).toBeVisible()
  expect(filasDe(cuenta).registros).toBe(0)

  await hoja.getByRole('button', { name: 'Buscar «una croqueta de la abuela»' }).click()
  const buscador = hoja.getByRole('searchbox', { name: 'Buscar un alimento para agregar' })
  await buscador.fill('croqueta')
  await hoja.getByRole('button', { name: 'Croqueta secreta' }).click()

  await hoja.getByRole('button', { name: `Cambiar ${ARROZ} por otro alimento` }).click()
  await buscador.fill('lenteja')
  await hoja.getByRole('button', { name: LENTEJAS }).click()
  await hoja.getByRole('combobox', { name: `Medida de ${LENTEJAS}` }).click()
  await page.getByRole('option', { name: 'gramos', exact: true }).click()
  await hoja.getByLabel(`Cantidad de ${LENTEJAS}`).fill('120')
  await hoja.getByRole('button', { name: 'Más Huevo duro' }).click()

  await hoja.getByLabel('Nombre').fill('Almuerzo escrito')
  await registrar.click()
  await hoja.getByRole('button', { name: 'Ahora no' }).click()
  await expect(registrado(page, 'Almuerzo escrito')).toHaveCount(1)
  await expect(datoDelResumen(page, 'Calorías')).toHaveText(/kcal/)
  expect(filasDe(cuenta)).toMatchObject({ registros: 1, registro_items: 3 })
  // Los valores son los de la tabla, no los del modelo.
  expect(
    sql(`SELECT i.nombre, i.gramos::float, i.kcal::float = round(a.kcal * i.gramos / 100, 2)::float
         FROM antojo.registro_items i JOIN antojo.alimentos a ON a.id = i.alimento_id
         WHERE i.dueno = '${cuenta.id}' AND a.dueno IS NULL ORDER BY i.nombre;`)
  ).toEqual(['Huevo duro|125|t', `${LENTEJAS}|120|t`])
})

test('si falla el proveedor, lo dice, conserva el texto y se puede reintentar', async ({
  page,
  cuenta,
}) => {
  await empezar(page, cuenta)
  await servirFunctionsDeIA(page)
  await configurarIA(page)
  await servirFunctionsDeIA(page, () =>
    Response.json(
      { type: 'error', error: { type: 'rate_limit_error', message: 'detalle interno' } },
      { status: 429 }
    )
  )
  await irA(page, 'Hoy')
  const hoja = await abrirRegistrar(page, 'Escribir')
  const texto = hoja.getByLabel('Qué comiste')
  const interpretar = hoja.getByRole('button', { name: 'Interpretar' })
  await texto.fill(TEXTO)
  await interpretar.click()
  await expect(hoja.getByText(/Claude recibió demasiados pedidos seguidos/)).toBeVisible()
  await expect(hoja.getByText('detalle interno')).toHaveCount(0)
  await expect(hoja.getByRole('button', { name: 'Ir a Ajustes' })).toHaveCount(0)
  await expect(texto).toHaveValue(TEXTO)

  await servirFunctionsDeIA(page, () =>
    Response.json(
      { type: 'error', error: { type: 'authentication_error', message: 'x' } },
      { status: 401 }
    )
  )
  await interpretar.click()
  await expect(hoja.getByText(/Claude no aceptó tu clave/)).toBeVisible()
  await expect(hoja.getByRole('button', { name: 'Ir a Ajustes' })).toBeVisible()

  await page.unroute('**/functions/v1/*')
  await page.route('**/functions/v1/*', (ruta) => ruta.abort('connectionreset'))
  await interpretar.click()
  await expect(hoja.getByText(/No pudimos conectarnos\. Revisá tu conexión/)).toBeVisible()
  await expect(texto).toHaveValue(TEXTO)

  await servirFunctionsDeIA(page, entiendeCasiTodo)
  await interpretar.click()
  await expect(hoja.getByRole('heading', { name: 'Esto entendimos' })).toBeVisible()
  expect(filasDe(cuenta).registros).toBe(0)
})

test('ir a Ajustes por la clave y volver no pierde el texto', async ({ page, cuenta }) => {
  await empezar(page, cuenta)
  await servirFunctionsDeIA(page)
  await configurarIA(page)
  await servirFunctionsDeIA(page, () => Response.json({ type: 'error' }, { status: 401 }))
  await irA(page, 'Hoy')
  const hoja = await abrirRegistrar(page, 'Escribir')
  await hoja.getByLabel('Qué comiste').fill(TEXTO)
  await hoja.getByRole('button', { name: 'Interpretar' }).click()
  await hoja.getByRole('button', { name: 'Ir a Ajustes' }).click()
  await expect(titulo(page, 'IA para cargar comidas')).toBeVisible()
  await cargarClave(page, 'Claude', `${CLAVE_DE_MENTIRA}-abcd`)
  await expect(page.getByText('Termina en abcd')).toBeVisible()

  const pedidos = await servirFunctionsDeIA(page, entiendeCasiTodo)
  await irA(page, 'Hoy')
  await abrirRegistrar(page)
  await expect(hoja.getByLabel('Qué comiste')).toHaveValue(TEXTO)
  await hoja.getByRole('button', { name: 'Interpretar' }).click()
  await expect(hoja.getByRole('heading', { name: 'Esto entendimos' })).toBeVisible()
  expect(pedidos[0].cabeceras.get('x-api-key')).toBe(`${CLAVE_DE_MENTIRA}-abcd`)
  const guardado = await page.evaluate(() =>
    JSON.stringify([{ ...localStorage }, { ...sessionStorage }, history.state])
  )
  expect(guardado).not.toContain(TEXTO)
})

test('una persona no ve ni usa las claves y los modelos de otra', async ({
  page,
  cuenta,
  otraCuenta,
}) => {
  await servirFunctionsDeIA(page, proveedorQueAnda)
  await empezar(page, cuenta)
  await configurarIA(page)
  await page.context().clearCookies()
  await page.evaluate(() => localStorage.clear())
  await entrar(page, otraCuenta)
  await consentir(page)
  await page.goto('/ajustes/ia')
  await expect(page.getByText('Sin clave')).toHaveCount(4)
  await expect(page.getByText(MODELO)).toHaveCount(0)
})

test('en un teléfono angosto entra todo', async ({ page, cuenta }) => {
  await empezar(page, cuenta)
  await servirFunctionsDeIA(page)
  await configurarIA(page)
  await page.setViewportSize({ width: 320, height: 640 })
  await expectSinDesborde(page)
  await servirFunctionsDeIA(page, entiendeCasiTodo)
  await irA(page, 'Hoy')
  const hoja = await abrirRegistrar(page, 'Escribir')
  await hoja.getByLabel('Qué comiste').fill(TEXTO)
  await hoja.getByRole('button', { name: 'Interpretar' }).click()
  await expect(hoja.getByRole('heading', { name: 'Esto entendimos' })).toBeVisible()
  await expectSinDesborde(page)
  expect(await hoja.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0)
})
