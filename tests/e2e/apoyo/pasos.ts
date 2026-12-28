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

export const irA = (page: Page, destino: 'Hoy' | 'Semana' | 'Comidas' | 'Ajustes') =>
  page.getByRole('link', { name: destino, exact: true }).click()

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
  await page.getByRole('list', { name: 'Resultados' }).getByRole('button', { name: nombre }).click()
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
  await irA(page, 'Hoy')
  await anotarAOjo(page, 'Empanadas')
  await page.getByRole('radiogroup', { name: 'Energía' }).getByRole('radio', { name: '3' }).click()
  await page.getByLabel('Notas').fill('Una nota mía.')
  await page.getByRole('switch', { name: 'Día completo' }).click()
  await expect(page.getByText('Guardado', { exact: true })).toHaveCount(3)
  await irA(page, 'Semana')
  await planearAOjo(page, 'Sopa planeada', '180')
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
