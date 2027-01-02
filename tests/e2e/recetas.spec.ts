import type { Page } from '@playwright/test'
import { filasDe, sql, type Cuenta } from './apoyo/cuentas'
import {
  abrirPlanear,
  accionDe,
  ARROZ,
  cocinarEsto,
  crearReceta,
  datoDelResumen,
  deshacer,
  empezar,
  enLaHeladera,
  enLaSemana,
  irA,
  LENTEJAS,
  registrado,
} from './apoyo/pasos'
import { expect, test } from './apoyo/prueba'

const GUISO = 'Guiso de arroz'
/**
 * La receta entera: 600 g de arroz (130 kcal/100 g) son 780 kcal y 400 g de lentejas (116 kcal/100 g), 464. En total 1244, y
 * una porción de las 4, 311 kcal: 150 g de arroz y 100 g de lentejas.
 */
const RECETA = {
  rinde: 4,
  ingredientes: [
    { buscar: 'arroz', nombre: ARROZ, gramos: 600 },
    { buscar: 'lenteja', nombre: LENTEJAS, gramos: 400 },
  ],
}

const verRecetas = async (page: Page) => {
  await irA(page, 'Comidas')
  await page.getByRole('tab', { name: 'Recetas' }).click()
}

const comerUna = (page: Page) =>
  page.getByRole('button', { name: `Comí una porción: ${GUISO}`, exact: true })

const loRegistrado = ({ id }: Cuenta) =>
  sql(`SELECT r.tanda_porciones::float, i.nombre, i.gramos::float, round(i.kcal, 1)::float
       FROM antojo.registros r JOIN antojo.registro_items i ON i.registro_id = r.id
       WHERE r.dueno = '${id}' ORDER BY r.created_at, i.nombre;`)

test.beforeEach(({ page, cuenta }) => empezar(page, cuenta))

test('una receta se cocina, se come de a porciones y lo que queda se descuenta solo', async ({
  page,
  cuenta,
  tocar,
}) => {
  await crearReceta(page, GUISO, RECETA)
  await expect(page.getByText('Rinde 4 porciones')).toBeVisible()
  await expect(page.getByText('La receta entera: 1.244 kcal.')).toBeVisible()
  await expect(page.getByText('311 kcal', { exact: true })).toBeVisible()
  await cocinarEsto(page)
  await expect(page.getByText(`En la heladera: 4 porciones de «${GUISO}».`)).toBeVisible()

  await verRecetas(page)
  const sobra = enLaHeladera(page, GUISO)
  await expect(sobra).toContainText('Quedan 4 porciones')
  await expect(sobra).toContainText('Cocinada hoy')
  await tocar(comerUna(page))
  await expect(sobra).toContainText('Quedan 3 porciones')
  // Lo que lleva una porción, no la receta entera.
  expect(loRegistrado(cuenta)).toEqual([`1|${ARROZ}|150|195`, `1|${LENTEJAS}|100|116`])

  await irA(page, 'Semana')
  const planear = await abrirPlanear(page)
  await planear.getByRole('tab', { name: 'Recetas' }).click()
  await planear.getByLabel('Cuántas porciones', { exact: true }).fill('2')
  await planear
    .getByRole('region', { name: 'En la heladera' })
    .getByRole('button', { name: GUISO })
    .click()
  await expect(planear).toBeHidden()
  await expect(enLaSemana(page, GUISO)).toContainText('Planeada · 2 porciones · ya cocinada')
  await verRecetas(page)
  await expect(sobra).toContainText('Quedan 3 porciones · 2 planeadas')

  await irA(page, 'Hoy')
  await expect(registrado(page, GUISO)).toContainText('1 porción · 311 kcal')
  await expect(datoDelResumen(page, 'Calorías')).toHaveText('311 kcal')
  await tocar(page.getByRole('button', { name: `Comí esto: ${GUISO}` }))
  await expect(registrado(page, GUISO)).toHaveCount(2)
  await expect(datoDelResumen(page, 'Calorías')).toHaveText('933 kcal')
  await verRecetas(page)
  await expect(sobra).toContainText('Queda 1 porción')
  await expect(sobra).not.toContainText('planeada')

  // Las porciones vuelven a la heladera, y lo planeado a estar sin responder.
  await deshacer(page, `Registraste «${GUISO}»`)
  await expect(sobra).toContainText('Quedan 3 porciones · 2 planeadas')
  expect(filasDe(cuenta)).toMatchObject({ tandas: 1, tanda_items: 2, registros: 1, plan: 1 })
  await irA(page, 'Hoy')
  await expect(datoDelResumen(page, 'Calorías')).toHaveText('311 kcal')
  await expect(page.getByRole('button', { name: `Comí esto: ${GUISO}` })).toBeVisible()
})

test('ajustar lo que queda no registra nada y se deshace', async ({ page, cuenta }) => {
  await crearReceta(page, GUISO, RECETA)
  await cocinarEsto(page)
  await verRecetas(page)
  const sobra = enLaHeladera(page, GUISO)
  const ajustar = async (motivo: string, porciones: string) => {
    await page.getByRole('button', { name: `Más acciones de ${GUISO}` }).click()
    await page.getByRole('menuitem', { name: 'Ajustar lo que queda' }).click()
    const hoja = page.getByRole('dialog', { name: /^Ajustar/ })
    await hoja.getByRole('radio', { name: motivo }).click()
    await hoja.getByRole('textbox').fill(porciones)
    await hoja.getByRole('button', { name: 'Guardar', exact: true }).click()
    return hoja
  }

  await expect(await ajustar('La comió otra persona', '1,5')).toBeHidden()
  await expect(sobra).toContainText('Quedan 2,5 porciones')
  await deshacer(page, `«${GUISO}»: quedan 2,5 porciones.`)
  await expect(sobra).toContainText('Quedan 4 porciones')

  await expect(await ajustar('Salieron más o menos porciones', '6')).toBeHidden()
  await expect(sobra).toContainText('Quedan 6 porciones')

  const deMas = await ajustar('La tiré', '7')
  await expect(deMas.getByText('No alcanza: quedan 6 porciones.')).toBeVisible()
  await deMas.getByRole('textbox').fill('6')
  await deMas.getByRole('button', { name: 'Guardar', exact: true }).click()
  await expect(deMas).toBeHidden()
  await expect(sobra).toHaveCount(0)
  await deshacer(page, 'no queda nada')
  await expect(sobra).toContainText('Quedan 6 porciones')
  expect(filasDe(cuenta)).toMatchObject({ tandas: 1, registros: 0 })
})

test('lo ya planeado sale de lo que se cocina, y corregir las porciones cambia lo que queda', async ({
  page,
  cuenta,
}) => {
  await crearReceta(page, GUISO, RECETA)
  await irA(page, 'Semana')
  const planear = await abrirPlanear(page)
  await planear.getByRole('tab', { name: 'Recetas' }).click()
  await planear
    .getByRole('region', { name: 'Para cocinar' })
    .getByRole('button', { name: GUISO })
    .click()
  await expect(planear).toBeHidden()
  await irA(page, 'Hoy')
  await page.getByRole('button', { name: `Cociné esto: ${GUISO}` }).click()
  const cocinar = page.getByRole('dialog', { name: /^Cociné/ })
  await expect(cocinar.getByRole('switch', { name: /^Hoy/ })).toBeChecked()
  await cocinar.getByRole('radio', { name: 'Dos recetas' }).click()
  await expect(cocinar.getByLabel('Cuántas porciones salieron', { exact: true })).toHaveValue('8')
  await cocinar.getByRole('button', { name: 'Guardar en la heladera' }).click()
  await expect(cocinar).toBeHidden()
  await page.getByRole('button', { name: `Comí esto: ${GUISO}` }).click()
  await expect(registrado(page, GUISO)).toContainText('1 porción · 311 kcal')

  await accionDe(page, GUISO, 'Editar')
  const editar = page.getByRole('dialog', { name: 'Editar' })
  const porciones = editar.getByLabel('Cuántas porciones', { exact: true })
  await porciones.fill('9')
  await expect(editar.getByText('No alcanza: quedan 8 porciones.')).toBeVisible()
  await porciones.fill('2,5')
  await editar.getByRole('button', { name: 'Guardar', exact: true }).click()
  await expect(editar).toBeHidden()
  // 2,5 × 311 = 777,5
  await expect(registrado(page, GUISO)).toContainText('2,5 porciones · 778 kcal')
  expect(loRegistrado(cuenta)).toEqual([`2.5|${ARROZ}|375|487.5`, `2.5|${LENTEJAS}|250|290`])
  await verRecetas(page)
  await expect(enLaHeladera(page, GUISO)).toContainText('Quedan 5,5 porciones')
})

test('un doble toque o una respuesta perdida no comen dos porciones', async ({ page, cuenta }) => {
  await crearReceta(page, GUISO, RECETA)
  await cocinarEsto(page)
  await verRecetas(page)
  const sobra = enLaHeladera(page, GUISO)
  await comerUna(page).dblclick()
  await expect(sobra).toContainText('Quedan 3 porciones')

  let cortar = true
  await page.route('**/rest/v1/rpc/registrar_comida', async (ruta) => {
    if (!cortar) return ruta.continue()
    cortar = false
    await ruta.fetch()
    return ruta.abort('connectionreset')
  })
  await expect(comerUna(page)).toHaveAttribute('aria-disabled', 'false')
  await comerUna(page).click()
  await page.getByRole('button', { name: 'Reintentar' }).click()
  await expect(sobra).toContainText('Quedan 2 porciones')
  expect(filasDe(cuenta).registros).toBe(2)
})
