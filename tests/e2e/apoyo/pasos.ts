import type { Page } from '@playwright/test'
import { expect } from './prueba'

/** Alimentos del catálogo piloto (`supabase/migrations/*_catalogo_piloto.sql`). */
export const ARROZ = 'Arroz blanco, cocido'
export const LENTEJAS = 'Lentejas, cocidas'
export const PAPA = 'Papa hervida, sin piel'

export const titulo = (page: Page, nombre: string | RegExp) =>
  page.getByRole('heading', { level: 1, name: nombre })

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

export const irA = (page: Page, destino: 'Hoy' | 'Comidas' | 'Ajustes') =>
  page.getByRole('link', { name: destino, exact: true }).click()

export async function abrirRegistrar(page: Page, pestana?: 'Alimentos' | 'A ojo') {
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

/** Una fila propia, por lo menos, en cada tabla. Termina en Ajustes. */
export async function cargarDeTodo(page: Page) {
  await crearHabitual(page, 'Arroz con lentejas')
  await crearAlimento(page, 'Budín casero')
  await irA(page, 'Hoy')
  await anotarAOjo(page, 'Empanadas')
  await page.getByRole('radiogroup', { name: 'Energía' }).getByRole('radio', { name: '3' }).click()
  await page.getByLabel('Notas').fill('Una nota mía.')
  await page.getByRole('switch', { name: 'Día completo' }).click()
  await expect(page.getByText('Guardado', { exact: true })).toHaveCount(3)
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

/** Un dato del resumen del día: «Calorías», «Proteínas»… */
export const datoDelResumen = (page: Page, nombre: string) =>
  page
    .locator('dl > div')
    .filter({ has: page.getByText(nombre, { exact: true }) })
    .locator('dd')
