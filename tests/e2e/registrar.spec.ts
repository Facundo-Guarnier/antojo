import { filasDe, sql } from './apoyo/cuentas'
import {
  abrirRegistrar,
  accionDe,
  agregarAlimento,
  anotarAOjo,
  ARROZ,
  crearHabitual,
  datoDelResumen,
  empezar,
  irA,
  LENTEJAS,
  PAPA,
  registrado,
  titulo,
} from './apoyo/pasos'
import { expect, test } from './apoyo/prueba'

const RPC_REGISTRAR = '**/rest/v1/rpc/registrar_comida'

declare global {
  interface Window {
    toques: number
  }
}

test.beforeEach(({ page, cuenta }) => empezar(page, cuenta))

test('una habitual se crea una vez y se registra en 3 toques o menos', async ({
  page,
  cuenta,
  tocar,
}) => {
  await crearHabitual(page, 'Arroz con lentejas')

  // Desde que se abre la app. Los cuenta el navegador: solo los de una persona son `isTrusted`.
  await page.goto('/')
  await page.evaluate(() => {
    window.toques = 0
    window.addEventListener('click', (e) => (window.toques += e.isTrusted ? 1 : 0), true)
  })
  await tocar(page.getByRole('button', { name: 'Registrar', exact: true }))
  await tocar(page.getByRole('dialog').getByRole('button', { name: 'Arroz con lentejas' }))
  await expect(registrado(page, 'Arroz con lentejas')).toHaveCount(1)

  const toques = await page.evaluate(() => window.toques)
  test.info().annotations.push({ type: 'toques', description: String(toques) })
  expect(toques).toBeGreaterThan(0)
  expect(toques).toBeLessThanOrEqual(3)
  expect(filasDe(cuenta)).toMatchObject({ comidas: 1, registros: 1, registro_items: 2 })
})

test('tres alimentos desde el buscador', async ({ page, cuenta }) => {
  const hoja = await abrirRegistrar(page, 'Alimentos')
  await agregarAlimento(page, 'arroz', ARROZ)
  await agregarAlimento(page, 'LENTÉJA', LENTEJAS)
  await agregarAlimento(page, 'papa', PAPA)
  await hoja.getByLabel('Nombre').fill('Plato de tres')
  await hoja.getByRole('button', { name: 'Registrar', exact: true }).click()
  await hoja.getByRole('button', { name: 'Ahora no' }).click()

  await expect(registrado(page, 'Plato de tres')).toHaveCount(1)
  await expect(datoDelResumen(page, 'Calorías')).toHaveText(/^[\d.]+ kcal$/)
  expect(filasDe(cuenta)).toMatchObject({ comidas: 0, registros: 1, registro_items: 3 })
})

test('una estimación sin calorías deja el total parcial, nunca en 0', async ({ page }) => {
  const calorias = datoDelResumen(page, 'Calorías')
  await anotarAOjo(page, 'Asado en lo de Beto')
  await expect(calorias).toHaveText('Sin dato')

  await anotarAOjo(page, 'Café con leche', '120')
  await expect(calorias).toHaveText('120 kcal, parcial')
  await expect(datoDelResumen(page, 'Proteínas')).toHaveText('Sin dato')
  await expect(page.locator('dl')).not.toContainText(/(^|\D)0 (kcal|g)/)
})

test('editar, repetir y borrar', async ({ page, cuenta }) => {
  await anotarAOjo(page, 'Tarta', '300')

  await accionDe(page, 'Tarta', 'Editar')
  const hoja = page.getByRole('dialog', { name: 'Editar' })
  await hoja.getByLabel('Qué comiste').fill('Tarta de acelga')
  await hoja.getByLabel('Calorías (opcional)').fill('350,5')
  await hoja.getByRole('button', { name: 'Guardar', exact: true }).click()
  await expect(hoja).toBeHidden()
  await expect(registrado(page, 'Tarta de acelga')).toHaveCount(1)
  expect(filasDe(cuenta)).toMatchObject({ registros: 1, registro_items: 1 })
  // El nombre anterior no queda guardado en ningún lado.
  expect(sql(`SELECT nombre FROM antojo.registro_items WHERE dueno = '${cuenta.id}';`)).toEqual([
    'Tarta de acelga',
  ])

  await accionDe(page, 'Tarta de acelga', 'Repetir ahora')
  await expect(registrado(page, 'Tarta de acelga')).toHaveCount(2)
  await expect(datoDelResumen(page, 'Calorías')).toHaveText('701 kcal')

  await page.getByRole('button', { name: 'Acciones de Tarta de acelga' }).first().click()
  await page.getByRole('menuitem', { name: 'Borrar' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Borrar' }).click()
  await expect(registrado(page, 'Tarta de acelga')).toHaveCount(1)
  expect(filasDe(cuenta)).toMatchObject({ registros: 1, registro_items: 1 })
})

test('«Deshacer» saca lo recién registrado, y el aviso no tapa la hoja siguiente', async ({
  page,
  cuenta,
}) => {
  const deshacer = page.getByRole('button', { name: 'Deshacer' })
  await anotarAOjo(page, 'Tostadas')
  await deshacer.click()
  await expect(registrado(page, 'Tostadas')).toHaveCount(0)
  expect(filasDe(cuenta).registros).toBe(0)

  await anotarAOjo(page, 'Fruta')
  await expect(deshacer).toBeVisible()
  await abrirRegistrar(page)
  await expect(page.getByText('Registraste «Fruta»')).toHaveCount(0)
})

test('si se corta la red, reintentar no duplica', async ({ page, cuenta }) => {
  const cortes = ['antes de llegar', 'después de guardarse']
  const ids: string[] = []
  await page.route(RPC_REGISTRAR, async (ruta) => {
    ids.push((ruta.request().postDataJSON() as { p: { id: string } }).p.id)
    const corte = cortes.shift()
    if (!corte) return ruta.continue()
    if (corte === 'después de guardarse') await ruta.fetch()
    return ruta.abort('connectionreset')
  })

  const hoja = await abrirRegistrar(page, 'A ojo')
  await hoja.getByLabel('Qué comiste').fill('Sopa')
  const registrar = hoja.getByRole('button', { name: 'Registrar', exact: true })
  const aviso = hoja.getByText('No se pudo registrar «Sopa». Revisá tu conexión')

  await registrar.click()
  await expect(aviso).toBeVisible()
  expect(filasDe(cuenta).registros).toBe(0)

  await registrar.click()
  await expect.poll(() => ids.length).toBe(2)
  await expect(aviso).toBeVisible()
  await expect(hoja.getByLabel('Qué comiste')).toHaveValue('Sopa')
  expect(filasDe(cuenta).registros).toBe(1)

  await registrar.click()
  await expect(hoja).toBeHidden()
  await expect(registrado(page, 'Sopa')).toHaveCount(1)
  expect(ids).toHaveLength(3)
  expect(new Set(ids).size).toBe(1)
  expect(filasDe(cuenta).registros).toBe(1)
})

test('si se pierde la respuesta al corregir y se ajusta algo más, queda uno solo', async ({
  page,
  cuenta,
}) => {
  await anotarAOjo(page, 'Tarta', '300')
  let cortar = true
  await page.route('**/rest/v1/rpc/reemplazar_registro', async (ruta) => {
    if (!cortar) return ruta.continue()
    cortar = false
    await ruta.fetch()
    return ruta.abort('connectionreset')
  })
  await accionDe(page, 'Tarta', 'Editar')
  const hoja = page.getByRole('dialog', { name: 'Editar' })
  const guardar = hoja.getByRole('button', { name: 'Guardar', exact: true })
  await hoja.getByLabel('Calorías (opcional)').fill('350')
  await guardar.click()
  await expect(hoja.getByText(/No se pudieron guardar los cambios/)).toBeVisible()
  await hoja.getByLabel('Calorías (opcional)').fill('400')
  await guardar.click()
  await expect(hoja).toBeHidden()
  await expect(datoDelResumen(page, 'Calorías')).toHaveText('400 kcal')
  await expect(registrado(page, 'Tarta')).toHaveCount(1)
  expect(filasDe(cuenta)).toMatchObject({ registros: 1, registro_items: 1 })
})

test('«atrás» cierra la hoja, no la pantalla, y pregunta si hay algo cargado', async ({ page }) => {
  await irA(page, 'Comidas')
  await expect(page).toHaveTitle('Comidas · Antojo')
  await irA(page, 'Hoy')
  await expect(page).toHaveTitle('Hoy · Antojo')
  const hoja = await abrirRegistrar(page, 'Alimentos')
  await agregarAlimento(page, 'arroz', ARROZ)
  await page.goBack()
  await page.getByRole('button', { name: 'Seguir cargando' }).click()
  await expect(hoja.getByRole('listitem', { name: ARROZ })).toBeVisible()
  await expect(page).toHaveURL(/\/$/)
  await page.goBack()
  await page.getByRole('button', { name: 'Salir sin registrar' }).click()
  await expect(hoja).toBeHidden()

  await anotarAOjo(page, 'Tostadas')
  await accionDe(page, 'Tostadas', 'Editar')
  await page.getByRole('dialog').getByLabel('Qué comiste').fill('Otra cosa')
  await page.goBack()
  await page.getByRole('button', { name: 'Salir sin guardar' }).click()
  await expect(registrado(page, 'Tostadas')).toHaveCount(1)
  await page.goBack()
  await expect(titulo(page, 'Comidas')).toBeVisible()
})

test('si falla una habitual de abajo de todo, el aviso queda a la vista', async ({
  page,
  cuenta,
}) => {
  await crearHabitual(page, 'Comida 0')
  sql(`INSERT INTO antojo.comidas (dueno, nombre)
       SELECT '${cuenta.id}', 'Comida ' || n FROM generate_series(1, 24) n;
       INSERT INTO antojo.ingredientes (dueno, comida_id, alimento_id, gramos, orden)
       SELECT c.dueno, c.id, i.alimento_id, i.gramos, i.orden FROM antojo.comidas c
       JOIN antojo.ingredientes i ON i.dueno = c.dueno
       WHERE c.dueno = '${cuenta.id}' AND c.nombre <> 'Comida 0';`)
  await page.goto('/')
  await page.route(RPC_REGISTRAR, (ruta) => ruta.abort('connectionreset'))
  const hoja = await abrirRegistrar(page)
  for (const cual of [12, 24]) {
    await hoja.getByRole('listitem').nth(cual).getByRole('button').click()
    await expect(hoja.getByText(/^No se pudo registrar/)).toBeInViewport({ ratio: 1 })
  }
})

test('en un teléfono angosto entra todo en la hoja', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  const hoja = await abrirRegistrar(page, 'Alimentos')
  await agregarAlimento(page, 'arroz', ARROZ)
  const caja = async (que: ReturnType<typeof hoja.getByRole>) => (await que.boundingBox())!
  const pestanas = await caja(hoja.getByRole('tablist'))
  const hora = await caja(hoja.getByLabel('Hora'))
  expect(hora.x + hora.width).toBeLessThanOrEqual(pestanas.x + pestanas.width + 1)
  // El texto de la medida entra entero.
  const recortada = await hoja
    .getByRole('combobox', { name: `Medida de ${ARROZ}` })
    .evaluate((e) => [...e.querySelectorAll('span')].some((s) => s.scrollWidth > s.clientWidth + 1))
  expect(recortada).toBe(false)
})

test('sin conexión avisa enseguida y conserva lo escrito', async ({ page, context, cuenta }) => {
  const hoja = await abrirRegistrar(page, 'A ojo')
  await hoja.getByLabel('Qué comiste').fill('Ensalada')
  await context.setOffline(true)
  await hoja.getByRole('button', { name: 'Registrar', exact: true }).click()
  await expect(hoja.getByText('No se pudo registrar «Ensalada»')).toBeVisible()
  await context.setOffline(false)
  await hoja.getByRole('button', { name: 'Registrar', exact: true }).click()
  await expect(registrado(page, 'Ensalada')).toHaveCount(1)
  expect(filasDe(cuenta).registros).toBe(1)
})

test('un doble toque registra una sola vez', async ({ page, cuenta }) => {
  await crearHabitual(page, 'Arroz con lentejas')
  await irA(page, 'Hoy')
  let pedidos = 0
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.url().endsWith('/rpc/registrar_comida')) pedidos++
  })

  const hoja = await abrirRegistrar(page)
  await hoja.getByRole('button', { name: 'Arroz con lentejas' }).dblclick()
  await expect(registrado(page, 'Arroz con lentejas')).toHaveCount(1)

  const otra = await abrirRegistrar(page, 'A ojo')
  await otra.getByLabel('Qué comiste').fill('Budín')
  await otra.getByRole('button', { name: 'Registrar', exact: true }).dblclick()
  await expect(registrado(page, 'Budín')).toHaveCount(1)

  expect(pedidos).toBe(2)
  expect(filasDe(cuenta).registros).toBe(2)
})

test('cambiar una habitual no cambia lo que ya se registró', async ({ page, cuenta }) => {
  await crearHabitual(page, 'Arroz con lentejas')
  await irA(page, 'Hoy')
  const hoja = await abrirRegistrar(page)
  await hoja.getByRole('button', { name: 'Arroz con lentejas' }).click()
  await expect(registrado(page, 'Arroz con lentejas')).toHaveCount(1)
  const kcal = () =>
    sql(`SELECT sum(kcal) FROM antojo.registro_items WHERE dueno = '${cuenta.id}';`)[0]
  const antes = kcal()

  await irA(page, 'Comidas')
  await accionDe(page, 'Arroz con lentejas', 'Editar')
  await page.getByRole('button', { name: `Más ${ARROZ}` }).click()
  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(page.getByText('Guardaste «Arroz con lentejas».')).toBeVisible()
  expect(Number(antes)).toBeGreaterThan(0)
  expect(kcal()).toBe(antes)
})
