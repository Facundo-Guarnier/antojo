import { readFile } from 'node:fs/promises'
import { filasDe, sql } from './apoyo/cuentas'
import {
  abrirPlanear,
  abrirRegistrar,
  anotarAOjo,
  cargarDeTodo,
  consentir,
  crearHabitual,
  datoDelResumen,
  empezar,
  enLaSemana,
  irA,
  planearAOjo,
  registrado,
  tarjetaDeHoy,
  titulo,
} from './apoyo/pasos'
import { MODELO } from '../apoyo/functions-de-ia'
import { expect, test } from './apoyo/prueba'

test.beforeEach(({ page, cuenta }) => empezar(page, cuenta))

test('un objetivo cargado se ve en el resumen de Hoy', async ({ page, cuenta }) => {
  await anotarAOjo(page, 'Empanadas', '450')
  await irA(page, 'Ajustes')
  await page.getByRole('link', { name: 'Cargar objetivos' }).click()
  await page.getByLabel(/^Calorías/).fill('2.000')
  await page.getByRole('button', { name: 'Guardar objetivos' }).click()
  // «2.000» puede ser dos o dos mil: se pide de nuevo en vez de adivinar.
  await expect(page.getByLabel(/^Calorías/)).toHaveAttribute('aria-invalid', 'true')
  await page.getByLabel(/^Calorías/).fill('2000')
  await page.getByRole('button', { name: 'Guardar objetivos' }).click()

  await expect(titulo(page, 'Ajustes')).toBeVisible()
  await irA(page, 'Hoy')
  await expect(datoDelResumen(page, 'Calorías')).toHaveText('450 kcal de 2.000')
  await expect(datoDelResumen(page, 'Proteínas')).toHaveText('Sin dato')
  expect(filasDe(cuenta).objetivos).toBe(1)
})

test('ocultar los números los saca de todos lados, también al recargar', async ({ page }) => {
  await crearHabitual(page, 'Arroz con lentejas')
  await irA(page, 'Hoy')
  await anotarAOjo(page, 'Empanadas', '450')
  await expect(page.getByText(/kcal/).first()).toBeVisible()
  await irA(page, 'Semana')
  await planearAOjo(page, 'Sopa planeada', '180')
  await expect(tarjetaDeHoy(page).getByText(/180 kcal/)).toBeVisible()
  await page.goto('/ajustes/objetivos')
  await page.getByLabel(/^Calorías/).fill('2000')
  await page.getByRole('button', { name: 'Guardar objetivos' }).click()

  await irA(page, 'Ajustes')
  const ocultar = page.getByRole('switch', { name: 'Ocultar calorías y nutrientes' })
  await ocultar.click()
  await expect(ocultar).toBeChecked()
  const sinNumeros = () => expect(page.getByText(/kcal|calorías/i)).toHaveCount(0)

  await irA(page, 'Hoy')
  await expect(registrado(page, 'Empanadas')).toBeVisible()
  await sinNumeros()
  const hoja = await abrirRegistrar(page, 'A ojo')
  await expect(hoja.getByLabel('Qué comiste')).toBeVisible()
  await sinNumeros()

  await page.goto('/semana')
  await expect(enLaSemana(page, 'Sopa planeada')).toBeVisible()
  await sinNumeros()
  await (await abrirPlanear(page, 'A ojo')).getByLabel('Qué comida').waitFor()
  await sinNumeros()

  await page.goto('/comidas')
  await expect(page.getByRole('link', { name: 'Arroz con lentejas' })).toBeVisible()
  await sinNumeros()
  await page.goto('/ajustes/objetivos')
  await expect(page.getByText('Los que cargaste')).toBeVisible()
  await sinNumeros()
  await page.goto('/')
  await expect(registrado(page, 'Empanadas')).toBeVisible()
  await sinNumeros()
})

test('exportar baja un archivo con todo lo propio', async ({ page, cuenta }) => {
  await cargarDeTodo(page)
  const bajada = page.waitForEvent('download')
  await page.getByRole('button', { name: /^Exportar/ }).click()
  const archivo = await bajada
  expect(archivo.suggestedFilename()).toMatch(/^antojo-\d{4}-\d\d-\d\d\.json$/)
  const datos = JSON.parse(await readFile(await archivo.path(), 'utf8')) as Record<
    string,
    { dueno?: string; alimento?: { dueno: string } }[]
  >

  expect(datos).toMatchObject({
    app: 'antojo',
    formato: 1,
    alimentos: [{ nombre: 'Budín casero' }],
    porciones: [{ nombre: 'rodaja', gramos: 60 }],
    comidas: expect.arrayContaining([
      expect.objectContaining({ nombre: 'Arroz con lentejas', rinde: null }),
      expect.objectContaining({ nombre: 'Guiso de arroz', rinde: 4 }),
    ]),
    tandas: [{ nombre: 'Guiso de arroz', porciones: 4 }],
    lista_items: [{ nombre: 'Servilletas', cantidad: '1 paquete', origen: 'mano' }],
    objetivos: [{ fibra_g: 25 }],
    sensaciones: [{ grupo: 'energia', valor: 3 }],
    registros: [{ nombre: 'Empanadas', tipo: 'estimacion' }],
    registro_items: [{ nombre: 'Empanadas', kcal: null }],
    dias: [{ completo: true, notas: 'Una nota mía.' }],
    plan: [{ nombre: 'Sopa planeada', kcal: 180, salteada: false }],
    eventos: [{ tipo: 'reunion', criterios: ['liviano'] }],
    preferencias: [{ consentimiento_version: 2 }],
    modelos_ia: [{ proveedor: 'claude', modelo: MODELO, predeterminado: true }],
  })
  // De la clave, solo de qué proveedor es: ni la clave, ni cifrada, ni en qué termina.
  const fecha = expect.any(String)
  expect(datos.claves_ia).toEqual([{ proveedor: 'claude', created_at: fecha, updated_at: fecha }])
  expect(JSON.stringify(datos)).not.toMatch(/cifrada|pista/)
  for (const [tabla, filas] of Object.entries(filasDe(cuenta))) {
    // Con 0 y 0 no se probaría nada.
    expect(filas, tabla).toBeGreaterThan(0)
    expect(datos[tabla], tabla).toHaveLength(filas)
    if (tabla === 'claves_ia') continue
    for (const fila of datos[tabla]) {
      expect(fila.dueno ?? fila.alimento?.dueno, tabla).toBe(cuenta.id)
    }
  }
})

test('retirar el consentimiento cierra la app sin borrar nada, y darlo de nuevo la reabre', async ({
  page,
  cuenta,
}) => {
  await anotarAOjo(page, 'Empanadas')
  await irA(page, 'Ajustes')
  await page.getByRole('button', { name: 'Retirar mi consentimiento' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Retirar' }).click()
  await expect(titulo(page, 'Antes de empezar')).toBeVisible()
  await page.goto('/')
  await expect(titulo(page, 'Antes de empezar')).toBeVisible()
  expect(filasDe(cuenta)).toMatchObject({ registros: 1, preferencias: 1 })
  expect(
    sql(
      `SELECT consentimiento_version IS NULL AND consentimiento_en IS NULL FROM antojo.preferencias WHERE dueno = '${cuenta.id}';`
    )
  ).toEqual(['t'])

  await consentir(page)
  await expect(registrado(page, 'Empanadas')).toBeVisible()
})

test('sin consentimiento se puede exportar y borrar lo propio, sin darlo de nuevo', async ({
  page,
  cuenta,
}) => {
  await anotarAOjo(page, 'Empanadas')
  await irA(page, 'Ajustes')
  await page.getByRole('button', { name: 'Retirar mi consentimiento' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Retirar' }).click()
  await expect(titulo(page, 'Antes de empezar')).toBeVisible()

  const bajada = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Exportar mis datos' }).click()
  const datos: unknown = JSON.parse(await readFile(await (await bajada).path(), 'utf8'))
  expect(datos).toMatchObject({ registros: [{ nombre: 'Empanadas' }] })

  await page.getByRole('button', { name: 'Borrar todo' }).click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByLabel(/Escribí BORRAR/).fill('BORRAR')
  await dialogo.getByRole('button', { name: 'Borrar todo' }).click()
  await expect(page.getByText('Tus datos se borraron.')).toBeVisible()
  await expect(page.getByText('Tus datos se borraron.')).toBeFocused()
  await expect(page.getByRole('button', { name: 'Exportar mis datos' })).toHaveCount(0)
  for (const [tabla, filas] of Object.entries(filasDe(cuenta))) expect(filas, tabla).toBe(0)
})

test('borrar todo deja 0 filas y la cuenta sigue', async ({ page, cuenta }) => {
  await cargarDeTodo(page)
  // Hay algo en cada tabla: si no, el 0 del final no probaría nada.
  for (const [tabla, filas] of Object.entries(filasDe(cuenta))) {
    expect(filas, tabla).toBeGreaterThan(0)
  }

  await page.getByRole('button', { name: 'Borrar todo' }).click()
  const dialogo = page.getByRole('dialog')
  const borrar = dialogo.getByRole('button', { name: 'Borrar todo' })
  await expect(borrar).toBeDisabled()
  await dialogo.getByLabel(/Escribí BORRAR/).fill('BORRAR')
  await borrar.click()
  await expect(titulo(page, 'Antes de empezar')).toBeVisible()
  for (const [tabla, filas] of Object.entries(filasDe(cuenta))) expect(filas, tabla).toBe(0)

  await page.goto('/')
  await consentir(page)
  await expect(page.getByText('Todavía no anotaste nada')).toBeVisible()
})
