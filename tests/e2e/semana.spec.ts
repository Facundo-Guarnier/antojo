import { filasDe, sql } from './apoyo/cuentas'
import {
  abrirPlanear,
  accionDe,
  crearHabitual,
  deshacer,
  diaDesdeHoy,
  empezar,
  enLaSemana,
  expectSinDesborde,
  irA,
  planearAOjo,
  registrado,
  tarjetaDeHoy,
  titulo,
} from './apoyo/pasos'
import { expect, test } from './apoyo/prueba'

test.beforeEach(({ page, cuenta }) => empezar(page, cuenta))

test('lo planeado se confirma desde Hoy con un toque, y se deshace', async ({
  page,
  cuenta,
  tocar,
}) => {
  await crearHabitual(page, 'Arroz con lentejas')
  await irA(page, 'Semana')
  await expect(page).toHaveTitle('Semana · Antojo')
  await expect(page.getByText('Esta semana no tiene nada planeado')).toBeVisible()
  const hoja = await abrirPlanear(page)
  await hoja.getByRole('button', { name: 'Arroz con lentejas' }).click()
  await expect(enLaSemana(page, 'Arroz con lentejas')).toContainText('Planeada')

  await irA(page, 'Hoy')
  const comi = page.getByRole('button', { name: 'Comí esto: Arroz con lentejas' })
  await tocar(comi)
  await expect(registrado(page, 'Arroz con lentejas')).toHaveCount(1)
  await expect(comi).toHaveCount(0)
  expect(filasDe(cuenta)).toMatchObject({ plan: 1, registros: 1, registro_items: 2 })
  await irA(page, 'Semana')
  await expect(enLaSemana(page, 'Arroz con lentejas')).toContainText('Comida')

  await deshacer(page, 'Registraste «Arroz con lentejas»')
  await expect(enLaSemana(page, 'Arroz con lentejas')).toContainText('Planeada')
  expect(filasDe(cuenta)).toMatchObject({ plan: 1, registros: 0 })
})

test('un doble toque o una respuesta perdida no registran dos veces', async ({ page, cuenta }) => {
  await irA(page, 'Semana')
  await planearAOjo(page, 'Sopa')
  await planearAOjo(page, 'Guiso')
  await irA(page, 'Hoy')
  await page.getByRole('button', { name: 'Comí esto: Sopa' }).dblclick()
  await expect(registrado(page, 'Sopa')).toHaveCount(1)

  let cortar = true
  await page.route('**/rest/v1/rpc/registrar_comida', async (ruta) => {
    if (!cortar) return ruta.continue()
    cortar = false
    await ruta.fetch()
    return ruta.abort('connectionreset')
  })
  await page.getByRole('button', { name: 'Comí esto: Guiso' }).click()
  await expect(registrado(page, 'Guiso')).toHaveCount(1)
  await page.getByRole('button', { name: 'Reintentar' }).click()
  await expect(page.getByText(/^Registraste «Guiso»/)).toBeVisible()
  await expect(registrado(page, 'Guiso')).toHaveCount(1)
  expect(filasDe(cuenta)).toMatchObject({ plan: 2, registros: 2 })
})

test('comer otra cosa la resuelve y queda dicho en la semana', async ({ page, cuenta }) => {
  await irA(page, 'Semana')
  await planearAOjo(page, 'Sopa')
  await irA(page, 'Hoy')
  await page.getByRole('button', { name: 'Comí otra cosa: Sopa' }).click()
  const hoja = page.getByRole('dialog', { name: 'Comí otra cosa' })
  await expect(hoja.getByText('En lugar de «Sopa».')).toBeVisible()
  await hoja.getByRole('tab', { name: 'A ojo' }).click()
  await hoja.getByLabel('Qué comiste').fill('Empanadas')
  await hoja.getByRole('button', { name: 'Registrar', exact: true }).click()
  await expect(registrado(page, 'Empanadas')).toHaveCount(1)
  await expect(page.getByRole('heading', { name: 'Lo planeado' })).toHaveCount(0)
  expect(
    sql(`SELECT p.nombre, r.nombre FROM antojo.registros r JOIN antojo.plan p ON p.id = r.plan_id
         WHERE r.dueno = '${cuenta.id}';`)
  ).toEqual(['Sopa|Empanadas'])
  await irA(page, 'Semana')
  await expect(enLaSemana(page, 'Sopa')).toContainText('Otra cosa: Empanadas')
})

test('saltear no registra nada y se puede volver atrás', async ({ page, cuenta }) => {
  await irA(page, 'Semana')
  await planearAOjo(page, 'Sopa', '180')
  await irA(page, 'Hoy')
  await page.getByRole('button', { name: 'Lo salteé: Sopa' }).click()
  await expect(page.getByText(/^Sopa · .*, salteada$/)).toBeVisible()
  expect(filasDe(cuenta).registros).toBe(0)
  await irA(page, 'Semana')
  await expect(enLaSemana(page, 'Sopa')).toContainText('Salteada')
  await irA(page, 'Hoy')
  await page.getByRole('button', { name: 'No lo salteé: Sopa' }).click()
  await expect(page.getByRole('button', { name: 'Comí esto: Sopa' })).toBeVisible()
  expect(sql(`SELECT salteada FROM antojo.plan WHERE dueno = '${cuenta.id}';`)).toEqual(['f'])
})

test('copiar la semana anterior: suma, pregunta si ya hay algo y se deshace', async ({
  page,
  cuenta,
}) => {
  sql(`INSERT INTO antojo.plan (dueno, dia, momento, nombre, salteada) VALUES
    ('${cuenta.id}', '${diaDesdeHoy(-7)}', 'cena', 'Tarta de la otra semana', true),
    ('${cuenta.id}', '${diaDesdeHoy(-7)}', 'almuerzo', 'Fideos de la otra semana', false);`)
  await irA(page, 'Semana')
  const copiar = page.getByRole('button', { name: 'Copiar la semana anterior' })
  await copiar.click()
  const hoy = tarjetaDeHoy(page)
  await expect(hoy.getByText('Tarta de la otra semana', { exact: true })).toBeVisible()
  // Lo salteado de la otra semana no vuelve salteado.
  await expect(hoy.getByText('Planeada', { exact: true })).toHaveCount(2)
  expect(filasDe(cuenta).plan).toBe(4)

  await copiar.click()
  const pregunta = page.getByRole('alertdialog')
  await expect(pregunta).toContainText('Esta semana ya tiene 2 comidas')
  await pregunta.getByRole('button', { name: 'Sumar' }).click()
  await expect(hoy.getByText('Planeada', { exact: true })).toHaveCount(4)
  await deshacer(page, 'Copiaste 2 comidas')
  await expect(hoy.getByText('Planeada', { exact: true })).toHaveCount(2)
  expect(filasDe(cuenta).plan).toBe(4)

  await page.getByRole('button', { name: 'Semana anterior', exact: true }).click()
  await expect(titulo(page, 'La semana pasada')).toBeVisible()
  await expect(copiar).toHaveCount(0)
})

test('mover, copiar a otro día, editar y borrar desde el menú', async ({ page, cuenta }) => {
  await irA(page, 'Semana')
  await planearAOjo(page, 'Sopa')
  await accionDe(page, 'Sopa', 'Editar')
  const editar = page.getByRole('dialog')
  await editar.getByLabel('Qué comida').fill('Sopa de calabaza')
  await editar.getByRole('button', { name: /^Guardar/ }).click()
  await expect(enLaSemana(page, 'Sopa de calabaza')).toHaveCount(1)

  await accionDe(page, 'Sopa de calabaza', 'Duplicar')
  await expect(enLaSemana(page, 'Sopa de calabaza')).toHaveCount(2)
  await deshacer(page, 'Duplicaste «Sopa de calabaza»')
  await expect(enLaSemana(page, 'Sopa de calabaza')).toHaveCount(1)

  await accionDe(page, 'Sopa de calabaza', 'Mover')
  const mover = page.getByRole('dialog', { name: /^Mover/ })
  await mover.getByRole('combobox', { name: 'Momento' }).click()
  await page.getByRole('option', { name: 'Merienda' }).click()
  await mover.getByRole('button', { name: 'Mover', exact: true }).click()
  await expect(mover).toBeHidden()
  await expect(tarjetaDeHoy(page).getByRole('heading', { name: 'Merienda' })).toBeVisible()

  await accionDe(page, 'Sopa de calabaza', 'Borrar')
  await expect(enLaSemana(page, 'Sopa de calabaza')).toHaveCount(0)
  await deshacer(page, 'Borraste «Sopa de calabaza»')
  await expect(enLaSemana(page, 'Sopa de calabaza')).toHaveCount(1)
  expect(filasDe(cuenta).plan).toBe(1)
})

test('en un teléfono angosto entran la semana, sus hojas y los cinco lugares de la barra', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await irA(page, 'Semana')
  await planearAOjo(page, 'Un guiso con un nombre bastante más largo que lo habitual')
  await expectSinDesborde(page)

  const barra = page.getByRole('navigation', { name: 'Navegación principal' })
  const lugares = await barra.locator('[data-slot="nav-destinos"] > li > *').evaluateAll((items) =>
    items.map((i) => {
      const { top, width, height } = i.getBoundingClientRect()
      return { top: Math.round(top), chico: width < 48 || height < 48 }
    })
  )
  expect(lugares).toHaveLength(5)
  // En una sola fila y del tamaño de un dedo.
  expect(new Set(lugares.map((l) => l.top)).size).toBe(1)
  expect(lugares.filter((l) => l.chico)).toEqual([])

  const hoja = await abrirPlanear(page, 'A ojo')
  const sobra = await hoja.evaluate((e) => e.scrollWidth - e.clientWidth)
  expect(sobra).toBeLessThanOrEqual(0)
  await page.keyboard.press('Escape')
  await irA(page, 'Hoy')
  await expect(page.getByRole('button', { name: /^Comí esto/ })).toBeVisible()
  await expectSinDesborde(page)
})
