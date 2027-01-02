import type { Page } from '@playwright/test'
import { sql, type Cuenta } from './apoyo/cuentas'
import {
  abrirPlanear,
  accionDe,
  agregarACompras,
  armarLista,
  ARROZ,
  crearHabitual,
  crearReceta,
  diaDesdeHoy,
  empezar,
  enLaSemana,
  expectListaSubida,
  expectSinDesborde,
  irA,
  planearAOjo,
  renglonDeCompra,
} from './apoyo/pasos'
import { expect, test } from './apoyo/prueba'

const GUISO = 'Guiso de arroz'
const HABITUAL = 'Arroz con lentejas'
const HUEVO = 'Huevo duro'
/** No tiene equivalencia en crudo. */
const PURE = 'Puré de papas con leche'

/** `tests/e2e/apoyo/pasos.ts`: una taza de arroz cocido (158 g) y una de lentejas cocidas (198 g). */
const crearComidas = async (page: Page) => {
  await crearReceta(page, GUISO, {
    rinde: 4,
    ingredientes: [
      { buscar: 'arroz', nombre: ARROZ, gramos: 600 },
      { buscar: 'huevo duro', nombre: HUEVO, gramos: 200 },
      { buscar: 'puré de papas', nombre: PURE, gramos: 500 },
    ],
  })
  await crearHabitual(page, HABITUAL)
}

async function planearReceta(page: Page, porciones: string) {
  const hoja = await abrirPlanear(page)
  await hoja.getByRole('tab', { name: 'Recetas' }).click()
  await hoja.getByLabel('Cuántas porciones', { exact: true }).fill(porciones)
  await hoja
    .getByRole('region', { name: 'Para cocinar' })
    .getByRole('button', { name: GUISO })
    .click()
  await expect(hoja).toBeHidden()
}

/** La de hoy, también mañana. Un domingo, mañana es de la semana que viene. */
async function copiarAManana(page: Page, nombre: string) {
  await accionDe(page, nombre, 'Copiar a otro día')
  const hoja = page.getByRole('dialog', { name: /^Copiar/ })
  const fecha = new Date(`${diaDesdeHoy(1)}T12:00:00Z`)
  if (fecha.getUTCDay() === 1) await hoja.getByRole('button', { name: 'Semana siguiente' }).click()
  await hoja.getByRole('button', { name: new RegExp(` ${fecha.getUTCDate()} de `) }).click()
  await hoja.getByRole('button', { name: 'Copiar', exact: true }).click()
  await expect(hoja).toBeHidden()
}

const DOS_DIAS = { desde: diaDesdeHoy(0), hasta: diaDesdeHoy(1) }

const enLaBase = ({ id }: Cuenta) =>
  sql(`SELECT nombre, rubro, gramos::float, unidades::float, cocido FROM antojo.lista_items
       WHERE dueno = '${id}' AND origen = 'plan' ORDER BY nombre;`)

const tachar = (page: Page, nombre: string) =>
  renglonDeCompra(page, nombre).getByRole('checkbox').click()
const expectTachado = (page: Page, nombre: string, tachado = true) =>
  expect(renglonDeCompra(page, nombre).getByRole('checkbox')).toBeChecked({ checked: tachado })

test.beforeEach(({ page, cuenta }) => empezar(page, cuenta))

test('la lista sale del plan: la receta una sola vez, en crudo, y avisa lo que no se pudo pasar', async ({
  page,
  cuenta,
}) => {
  await crearComidas(page)
  await irA(page, 'Semana')
  await planearReceta(page, '1')
  await copiarAManana(page, GUISO)
  const hoja = await abrirPlanear(page)
  await hoja.getByRole('button', { name: HABITUAL }).click()
  await expect(hoja).toBeHidden()
  await planearAOjo(page, 'Sopa')
  expect(
    sql(`SELECT nombre, dia, porciones::float FROM antojo.plan
         WHERE dueno = '${cuenta.id}' ORDER BY nombre, dia;`)
  ).toEqual([
    `${HABITUAL}|${DOS_DIAS.desde}|1`,
    `${GUISO}|${DOS_DIAS.desde}|1`,
    `${GUISO}|${DOS_DIAS.hasta}|1`,
    `Sopa|${DOS_DIAS.desde}|1`,
  ])

  await irA(page, 'Compras')
  await expect(page).toHaveTitle('Compras · Antojo')
  await expect(page.getByText('Todavía no armaste la lista')).toBeVisible()
  await armarLista(page, DOS_DIAS)
  await expect(
    page.getByText('Una comida planeada a ojo no suma: no sabemos qué lleva.')
  ).toBeVisible()
  // Dos porciones de una receta que rinde 4 son una receta entera.
  // Arroz: (600 + 158) × 0,38 = 288,04. Lentejas: 198 × 0,37 = 73,26.
  // Huevos: 200 g son 4 de 50, y con la cáscara pesan 200 × 1,14 = 228. El puré queda como está.
  expect(enLaBase(cuenta)).toEqual([
    'Arroz blanco|almacen|288.04||f',
    'Huevos|lacteos|228|4|f',
    'Lentejas|almacen|73.26||f',
    `${PURE}|verduleria|500||t`,
  ])
  await expect(renglonDeCompra(page, 'Arroz blanco')).toContainText('unos 290 g')
  await expect(renglonDeCompra(page, 'Huevos')).toContainText('4 unidades · unos 230 g')
  await expect(renglonDeCompra(page, 'Lentejas')).toContainText('unos 75 g')
  await expect(renglonDeCompra(page, PURE)).toContainText('unos 500 g · peso ya cocido')
  await expect(page.getByRole('region', { name: 'Almacén' }).getByRole('listitem')).toHaveCount(2)

  await page.setViewportSize({ width: 320, height: 640 })
  await expectSinDesborde(page)
})

test('tachar, agregar, corregir y quitar sobreviven a rearmar; una lista nueva empieza de cero', async ({
  page,
  cuenta,
}) => {
  await crearComidas(page)
  await irA(page, 'Semana')
  await planearReceta(page, '2')
  const hoja = await abrirPlanear(page)
  await hoja.getByRole('button', { name: HABITUAL }).click()
  await expect(hoja).toBeHidden()
  await irA(page, 'Compras')
  await armarLista(page, DOS_DIAS)

  await tachar(page, 'Arroz blanco')
  await expectTachado(page, 'Arroz blanco')
  await expect(page.getByText('Tachado (1)')).toBeVisible()
  await agregarACompras(page, 'Servilletas', '1 paquete')
  await agregarACompras(page, 'Detergente')
  await tachar(page, 'Detergente')
  await accionDe(page, 'Lentejas', 'Corregir la cantidad')
  const corregir = page.getByRole('dialog', { name: /^Cuánto comprar/ })
  await expect(corregir.getByText('Según lo planeado: unos 75 g.')).toBeVisible()
  await corregir.getByLabel('Cantidad').fill('1 bolsa')
  await corregir.getByRole('button', { name: 'Guardar' }).click()
  await expect(renglonDeCompra(page, 'Lentejas')).toContainText('1 bolsa')
  await accionDe(page, PURE, 'Quitar de la lista')
  await expect(page.getByText('Lo que quitaste (1)')).toBeVisible()

  const comoQuedo = async () => {
    await expectTachado(page, 'Detergente')
    await expectTachado(page, 'Servilletas', false)
    await expect(renglonDeCompra(page, 'Servilletas')).toContainText('1 paquete')
    await expect(renglonDeCompra(page, 'Lentejas')).toContainText('1 bolsa')
    await expect(renglonDeCompra(page, PURE)).toHaveCount(0)
    await expect(page.getByText('Lo que quitaste (1)')).toBeVisible()
  }
  await armarLista(page, DOS_DIAS, 'Actualizar con el plan')
  await comoQuedo()
  await expectTachado(page, 'Arroz blanco')
  await page.reload()
  await comoQuedo()
  await expectTachado(page, 'Arroz blanco')

  // Con 3 más son 5 porciones: dos recetas. Arroz (1200 + 158) × 0,38 = 516,04 y huevos 400 × 1,14 = 456.
  await irA(page, 'Semana')
  await planearReceta(page, '3')
  await expect(enLaSemana(page, GUISO)).toHaveCount(2)
  await irA(page, 'Compras')
  await armarLista(page, DOS_DIAS, 'Actualizar con el plan')
  await comoQuedo()
  await expect(renglonDeCompra(page, 'Arroz blanco')).toContainText(
    'Compraste para 290 g, ahora hacen falta 550 g'
  )
  await expectTachado(page, 'Arroz blanco', false)
  await expect(renglonDeCompra(page, 'Huevos')).toContainText('8 unidades · unos 460 g')
  expect(enLaBase(cuenta)).toEqual([
    'Arroz blanco|almacen|516.04||f',
    'Huevos|lacteos|456|8|f',
    'Lentejas|almacen|73.26||f',
    `${PURE}|verduleria|1000||t`,
  ])

  await armarLista(page, DOS_DIAS, 'Empezar una lista nueva')
  // Lo anotado a mano que no se compró sigue haciendo falta.
  await expectTachado(page, 'Servilletas', false)
  await expect(renglonDeCompra(page, 'Detergente')).toHaveCount(0)
  await expectTachado(page, 'Arroz blanco', false)
  await expect(renglonDeCompra(page, 'Arroz blanco')).toContainText('unos 550 g')
  await expect(renglonDeCompra(page, 'Arroz blanco')).not.toContainText('Compraste')
  await expect(renglonDeCompra(page, 'Lentejas')).toContainText('unos 75 g')
  await expect(renglonDeCompra(page, PURE)).toContainText('1 kg · peso ya cocido')
  await expect(page.getByText(/^Lo que quitaste/)).toHaveCount(0)
})

test('lo ya cocinado y lo ya comido no se vuelven a comprar', async ({ page, cuenta }) => {
  await crearComidas(page)
  await irA(page, 'Semana')
  await planearReceta(page, '1')
  const hoja = await abrirPlanear(page)
  await hoja.getByRole('button', { name: HABITUAL }).click()
  await expect(hoja).toBeHidden()
  await irA(page, 'Compras')
  await armarLista(page, DOS_DIAS)
  await expect(renglonDeCompra(page, 'Huevos')).toBeVisible()

  await irA(page, 'Hoy')
  await page.getByRole('button', { name: `Cociné esto: ${GUISO}` }).click()
  const cocinar = page.getByRole('dialog', { name: /^Cociné/ })
  await cocinar.getByRole('button', { name: 'Guardar en la heladera' }).click()
  await expect(cocinar).toBeHidden()
  await irA(page, 'Compras')
  await armarLista(page, DOS_DIAS, 'Actualizar con el plan')
  await expect(renglonDeCompra(page, 'Huevos')).toHaveCount(0)
  // Solo la habitual: 158 × 0,38 = 60,04.
  expect(enLaBase(cuenta)).toEqual(['Arroz blanco|almacen|60.04||f', 'Lentejas|almacen|73.26||f'])

  await irA(page, 'Hoy')
  await page.getByRole('button', { name: `Comí esto: ${HABITUAL}` }).click()
  await expect(page.getByText(`Registraste «${HABITUAL}»`)).toBeVisible()
  await irA(page, 'Compras')
  await armarLista(page, DOS_DIAS, 'Actualizar con el plan')
  await expect(page.getByText('No hay nada para comprar')).toBeVisible()
  expect(enLaBase(cuenta)).toEqual([])
})

test('lo tachado sin señal se ve en el momento y sube al volver', async ({
  page,
  context,
  cuenta,
}) => {
  await irA(page, 'Compras')
  await agregarACompras(page, 'Pan')
  await expectListaSubida(page)
  await context.setOffline(true)
  await tachar(page, 'Pan')
  await agregarACompras(page, 'Yerba')
  await expectTachado(page, 'Pan')
  await expect(page.getByText('Sin conexión: 2 cambios para subir')).toBeVisible()
  const estado = () =>
    sql(`SELECT nombre, tachado_en IS NOT NULL FROM antojo.lista_items
         WHERE dueno = '${cuenta.id}' ORDER BY nombre;`)
  expect(estado()).toEqual(['Pan|f'])
  await context.setOffline(false)
  await expectListaSubida(page)
  await expect(page.getByText(/^Sin conexión/)).toHaveCount(0)
  expect(estado()).toEqual(['Pan|t', 'Yerba|f'])
})
