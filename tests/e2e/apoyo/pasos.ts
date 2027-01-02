import type { Page } from '@playwright/test'
import { diaDeHoy, sumarDias } from '../../../src/lib/dia'
import { CLAVE_DE_MENTIRA, MODELO } from '../../apoyo/functions-de-ia'
import { servirFunctionsDeIA } from './ia'
import { expect } from './prueba'

/** Alimentos del catálogo piloto (`supabase/migrations/*_catalogo_piloto.sql`). */
export const ARROZ = 'Arroz blanco, cocido'
export const LENTEJAS = 'Lentejas, cocidas'
export const PAPA = 'Papa hervida, sin piel'

export const titulo = (page: Page, nombre: string | RegExp) =>
  page.getByRole('heading', { level: 1, name: nombre })

/** El día de Antojo que está a esa distancia de hoy, en la zona de `playwright.config.ts`. */
export const diaDesdeHoy = (dias: number) =>
  sumarDias(diaDeHoy('America/Argentina/Buenos_Aires'), dias)

/** El formulario del login propio. No espera a ver qué pasa después. */
export async function entrar(page: Page, { email, clave }: { email: string; clave: string }) {
  await page.goto('/entrar')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Contraseña', { exact: true }).fill(clave)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
}

export async function consentir(page: Page) {
  await page.getByRole('button', { name: 'Dar mi consentimiento y empezar' }).click()
  await expect(titulo(page, 'Hoy')).toBeVisible()
}

/** De la entrada a Hoy, con una cuenta nueva. */
export async function empezar(page: Page, cuenta: { email: string; clave: string }) {
  await entrar(page, cuenta)
  await consentir(page)
}

type Destino = 'Hoy' | 'Semana' | 'Comidas' | 'Compras' | 'Ajustes'

/** En el teléfono, lo que no entra en la barra de abajo está en «Más». */
export async function irA(page: Page, destino: Destino) {
  const enlace = page.getByRole('link', { name: destino, exact: true })
  const mas = page.getByRole('button', { name: 'Más', exact: true })
  await expect(enlace.or(mas).first()).toBeVisible()
  if (!(await enlace.isVisible())) await mas.click()
  await enlace.click()
}

export async function abrirRegistrar(page: Page, pestana?: 'Alimentos' | 'A ojo' | 'Escribir') {
  await page.getByRole('button', { name: 'Registrar', exact: true }).click()
  const hoja = page.getByRole('dialog')
  await expect(hoja).toBeVisible()
  if (pestana) await hoja.getByRole('tab', { name: pestana }).click()
  return hoja
}

/** Busca y agrega un alimento en la hoja o en el formulario de una comida. */
export async function agregarAlimento(page: Page, busqueda: string, nombre: string) {
  await page.getByRole('searchbox', { name: 'Buscar un alimento para agregar' }).fill(busqueda)
  // Por el nombre entero: «Puré de papas con leche» también es el principio de otro.
  await page
    .getByRole('list', { name: 'Resultados' })
    .getByRole('button')
    .filter({ has: page.getByText(nombre, { exact: true }) })
    .click()
  await expect(
    page.getByRole('list', { name: 'Alimentos agregados' }).getByRole('listitem', { name: nombre })
  ).toBeVisible()
}

export async function anotarAOjo(page: Page, nombre: string, kcal = '') {
  const hoja = await abrirRegistrar(page, 'A ojo')
  await hoja.getByLabel('Qué comiste').fill(nombre)
  if (kcal) await hoja.getByLabel('Calorías (opcional)').fill(kcal)
  await hoja.getByRole('button', { name: 'Registrar', exact: true }).click()
  await expect(hoja).toBeHidden()
  await expect(registrado(page, nombre)).toBeVisible()
}

export async function crearHabitual(page: Page, nombre: string) {
  await page.goto('/comidas/nueva')
  await page.getByLabel('Nombre').fill(nombre)
  await agregarAlimento(page, 'arroz', ARROZ)
  await agregarAlimento(page, 'lenteja', LENTEJAS)
  await page.getByRole('button', { name: 'Guardar comida' }).click()
  await expect(titulo(page, 'Comidas')).toBeVisible()
  await expect(page.getByRole('link', { name: nombre, exact: true })).toBeVisible()
}

export interface IngredienteDePrueba {
  buscar: string
  nombre: string
  gramos: number
}

/** Con las cantidades en gramos, que son las de toda la receta. Termina en la pantalla de la receta. */
export async function crearReceta(
  page: Page,
  nombre: string,
  { rinde, ingredientes }: { rinde: number; ingredientes: IngredienteDePrueba[] }
) {
  await page.goto('/comidas/nueva?tipo=receta')
  await page.getByLabel('Nombre').fill(nombre)
  await page.getByLabel('Cuántas porciones rinde').fill(String(rinde))
  for (const { buscar, nombre: alimento, gramos } of ingredientes) {
    await agregarAlimento(page, buscar, alimento)
    await page.getByRole('combobox', { name: `Medida de ${alimento}` }).click()
    await page.getByRole('option', { name: 'gramos', exact: true }).click()
    await page.getByLabel(`Cantidad de ${alimento}`).fill(String(gramos))
  }
  await page.getByLabel('Preparación (opcional)').fill('Mezclar todo y servir.')
  await page.getByRole('button', { name: 'Guardar receta' }).click()
  await expect(titulo(page, nombre)).toBeVisible()
}

/** Desde la pantalla de la receta, con lo que propone la hoja: una vez, hoy. */
export async function cocinarEsto(page: Page) {
  await page.getByRole('button', { name: 'Cociné esto', exact: true }).click()
  const hoja = page.getByRole('dialog', { name: /^Cociné/ })
  await hoja.getByRole('button', { name: 'Guardar en la heladera' }).click()
  await expect(hoja).toBeHidden()
}

/** Lo que queda de algo cocinado, en Comidas → Recetas. */
export const enLaHeladera = (page: Page, nombre: string) =>
  page
    .getByRole('region', { name: 'En la heladera' })
    .getByRole('listitem')
    .filter({ has: page.getByRole('heading', { name: nombre, exact: true }) })

/** Un alimento propio, con una porción casera. */
export async function crearAlimento(page: Page, nombre: string) {
  await page.goto('/comidas/alimentos/nuevo')
  await page.getByLabel('Nombre').fill(nombre)
  await page.getByRole('button', { name: 'Agregar porción' }).click()
  await page.getByLabel('Medida').fill('rodaja')
  await page.getByLabel('Gramos', { exact: true }).fill('60')
  await page.getByRole('button', { name: /^Guardar/ }).click()
  await expect(page.getByText(`Guardaste «${nombre}»`)).toBeVisible()
}

/** El día actual en Semana. */
export const tarjetaDeHoy = (page: Page) => page.locator('section[aria-current="date"]')

/** Lo que se llama así en Semana, en cualquier día. */
export const enLaSemana = (page: Page, nombre: string) =>
  page
    .getByRole('group', { name: 'Los días de la semana' })
    .getByRole('listitem')
    .filter({ has: page.getByRole('button', { name: `Acciones de ${nombre}`, exact: true }) })

export async function abrirPlanear(page: Page, pestana?: 'A ojo') {
  await tarjetaDeHoy(page)
    .getByRole('button', { name: /^Agregar/ })
    .click()
  const hoja = page.getByRole('dialog', { name: /^Planear/ })
  await expect(hoja).toBeVisible()
  if (pestana) await hoja.getByRole('tab', { name: pestana }).click()
  return hoja
}

/** Desde Semana, para hoy. */
export async function planearAOjo(page: Page, nombre: string, kcal = '') {
  const hoja = await abrirPlanear(page, 'A ojo')
  await hoja.getByLabel('Qué comida').fill(nombre)
  if (kcal) await hoja.getByLabel('Calorías (opcional)').fill(kcal)
  await hoja.getByRole('button', { name: 'Planear', exact: true }).click()
  await expect(hoja).toBeHidden()
  await expect(enLaSemana(page, nombre)).toBeVisible()
}

/** Cada renglón de Compras. Tachado o no, también los que ya están abajo. */
export const renglonDeCompra = (page: Page, nombre: string) =>
  page
    .getByRole('group', { name: 'La lista' })
    .getByRole('listitem')
    .filter({ has: page.getByRole('button', { name: `Acciones de ${nombre}`, exact: true }) })

/** Desde Compras, para esos días. Sirve para la primera vez y para actualizarla. */
export async function armarLista(
  page: Page,
  { desde, hasta }: { desde: string; hasta: string },
  accion: 'Armar la lista' | 'Actualizar con el plan' | 'Empezar una lista nueva' = 'Armar la lista'
) {
  const abrir = accion === 'Armar la lista' ? accion : 'Actualizar con el plan'
  await page.getByRole('button', { name: abrir, exact: true }).click()
  const hoja = page.getByRole('dialog', { name: abrir })
  await hoja.getByRole('radio', { name: 'Elegir los días' }).click()
  await hoja.getByLabel('Desde').fill(desde)
  await hoja.getByLabel('Hasta').fill(hasta)
  await hoja.getByRole('button', { name: accion, exact: true }).click()
  if (accion === 'Empezar una lista nueva') {
    await page.getByRole('alertdialog').getByRole('button', { name: 'Empezar de nuevo' }).click()
  }
  await expect(hoja).toBeHidden()
}

/** Lo de Compras se ve enseguida y sube después: antes de mirar la base o de irse de la página hay que esperarlo. */
export async function expectListaSubida(page: Page) {
  const sinSubir = () =>
    page.evaluate(
      () => Object.keys(localStorage).filter((c) => /^antojo:lista:.*:cambio:/.test(c)).length
    )
  await expect.poll(sinSubir).toBe(0)
}

export async function agregarACompras(page: Page, nombre: string, cantidad = '') {
  await page.getByLabel('Qué falta').fill(nombre)
  await page.getByLabel('Cantidad', { exact: true }).fill(cantidad)
  await page.getByRole('button', { name: 'Agregar', exact: true }).click()
  await expect(renglonDeCompra(page, nombre)).toBeVisible()
}

interface DatosDelEvento {
  tipo: string
  nombre?: string
  criterios?: string[]
}

/** Llena y guarda el formulario que está abierto. Termina en la pantalla del evento. */
export async function completarEvento(page: Page, { tipo, nombre, criterios }: DatosDelEvento) {
  await expect(titulo(page, 'Evento nuevo')).toBeVisible()
  await page.getByRole('radio', { name: tipo }).click()
  if (nombre) await page.getByLabel('Nombre (opcional)').fill(nombre)
  for (const criterio of criterios ?? []) {
    await page.getByLabel('Criterio (opcional)').fill(criterio)
    await page.getByRole('button', { name: 'Agregar', exact: true }).click()
  }
  await page.getByRole('button', { name: 'Guardar evento' }).click()
  await expect(titulo(page, nombre ?? tipo)).toBeVisible()
}

export async function expectSinDesborde(page: Page) {
  const sobra = () =>
    page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  await expect.poll(sobra).toBeLessThanOrEqual(0)
}

/** En Ajustes → IA. La clave se la guarda la function de verdad: hace falta `servirFunctionsDeIA`. */
export async function cargarClave(page: Page, proveedor: string, clave: string) {
  await page
    .getByRole('button', { name: `la clave de ${proveedor}` })
    .first()
    .click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByLabel('Clave', { exact: true }).fill(clave)
  await dialogo.getByRole('button', { name: 'Guardar clave' }).click()
}

export async function agregarModelo(page: Page, proveedor: string, modelo: string, nombre = '') {
  await page.getByRole('button', { name: 'Agregar modelo' }).click()
  const dialogo = page.getByRole('dialog')
  const lista = dialogo.getByRole('combobox', { name: 'Proveedor' })
  if ((await lista.textContent()) !== proveedor) {
    await lista.click()
    await page.getByRole('option', { name: proveedor }).click()
  }
  await dialogo.getByLabel('Id del modelo').fill(modelo)
  if (nombre) await dialogo.getByLabel('Nombre (opcional)').fill(nombre)
  await dialogo.getByRole('button', { name: 'Agregar', exact: true }).click()
  await expect(dialogo).toBeHidden()
  await expect(page.getByRole('radio', { name: nombre || modelo })).toBeVisible()
}

/** Una clave y un modelo de Claude, que queda elegido. Termina en esa pantalla. */
export async function configurarIA(page: Page) {
  await page.goto('/ajustes/ia')
  await cargarClave(page, 'Claude', CLAVE_DE_MENTIRA)
  await expect(page.getByText(`Termina en ${CLAVE_DE_MENTIRA.slice(-4)}`)).toBeVisible()
  await agregarModelo(page, 'Claude', MODELO)
  await expect(page.getByRole('radio', { name: MODELO })).toBeChecked()
}

/** Una fila propia, por lo menos, en cada tabla. Termina en Ajustes. */
export async function cargarDeTodo(page: Page) {
  await servirFunctionsDeIA(page)
  await configurarIA(page)
  await crearHabitual(page, 'Arroz con lentejas')
  await crearAlimento(page, 'Budín casero')
  await crearReceta(page, 'Guiso de arroz', {
    rinde: 4,
    ingredientes: [{ buscar: 'arroz', nombre: ARROZ, gramos: 600 }],
  })
  await cocinarEsto(page)
  await irA(page, 'Hoy')
  await anotarAOjo(page, 'Empanadas')
  await page.getByRole('radiogroup', { name: 'Energía' }).getByRole('radio', { name: '3' }).click()
  await page.getByLabel('Notas').fill('Una nota mía.')
  await page.getByRole('switch', { name: 'Día completo' }).click()
  await expect(page.getByText('Guardado', { exact: true })).toHaveCount(3)
  await irA(page, 'Semana')
  await planearAOjo(page, 'Sopa planeada', '180')
  await irA(page, 'Compras')
  await armarLista(page, { desde: diaDesdeHoy(0), hasta: diaDesdeHoy(1) })
  await agregarACompras(page, 'Servilletas', '1 paquete')
  await expectListaSubida(page)
  await page.goto('/eventos/nuevo')
  await completarEvento(page, { tipo: 'Reunión', criterios: ['liviano'] })
  await page.goto('/ajustes/objetivos')
  await page.getByLabel(/^Fibra/).fill('25')
  await page.getByRole('button', { name: 'Guardar objetivos' }).click()
  await expect(titulo(page, 'Ajustes')).toBeVisible()
}

/** Lo registrado en el día que se está mirando, con ese nombre. */
export const registrado = (page: Page, nombre: string) =>
  page
    .getByRole('group', { name: 'Lo que comiste' })
    .getByRole('listitem')
    .filter({ hasText: nombre })

export async function accionDe(page: Page, nombre: string, accion: string) {
  await page.getByRole('button', { name: `Acciones de ${nombre}` }).click()
  await page.getByRole('menuitem', { name: accion }).click()
}

/** El «Deshacer» de ese aviso. Uno que se está yendo sigue un instante en la página. */
export const deshacer = (page: Page, aviso: string | RegExp) =>
  page
    .locator('[data-sonner-toast]')
    .filter({ hasText: aviso })
    .getByRole('button', { name: 'Deshacer' })
    .click()

/** Un dato del resumen del día: «Calorías», «Proteínas»… */
export const datoDelResumen = (page: Page, nombre: string) =>
  page
    .locator('dl > div')
    .filter({ has: page.getByText(nombre, { exact: true }) })
    .locator('dd')
