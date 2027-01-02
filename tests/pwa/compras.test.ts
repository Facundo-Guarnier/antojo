import type { Page } from '@playwright/test'
import { CUENTA, esperarServiceWorker, expect, test } from './servicios'

const item = (page: Page, nombre: string) =>
  page.getByRole('checkbox', { name: new RegExp(nombre) })
/** La app entera, y no la pantalla de sin conexión. */
const navegacion = (page: Page) => page.getByRole('navigation').first()
const copia = (page: Page) =>
  page.evaluate(() => Object.keys(localStorage).filter((c) => c.startsWith('antojo:lista:')))

/** Una sola visita, a otra pantalla: lo que hace falta sin conexión se tiene que haber bajado igual. */
async function primeraVisita(page: Page, a = '/ajustes') {
  await page.goto(a)
  await expect(navegacion(page)).toBeVisible()
  await esperarServiceWorker(page)
  await expect.poll(() => copia(page)).toEqual([`antojo:lista:${CUENTA}:copia`])
}

test('sin señal desde la primera visita: se tacha, se agrega, y al volver sube una sola vez', async ({
  page,
  servicios,
}) => {
  await primeraVisita(page)
  await servicios.cortar()
  await page.goto('/semana')

  await expect(page.getByRole('heading', { level: 1, name: 'Compras' })).toBeVisible()
  await expect(navegacion(page)).toBeHidden()
  for (const nombre of ['Tomate', 'Cebolla', 'Arroz', 'Lentejas', 'Leche']) {
    await item(page, nombre).click()
  }
  await page.getByLabel('Qué falta').fill('Servilletas')
  await page.keyboard.press('Enter')
  await expect(page.getByText('Sin conexión: 6 cambios para subir')).toBeVisible()

  // El teléfono cerró la app: al abrirla de nuevo está todo.
  await page.reload()
  await expect(item(page, 'Tomate')).toBeChecked()
  await expect(item(page, 'Servilletas')).not.toBeChecked()
  await expect(page.getByText('Sin conexión: 6 cambios para subir')).toBeVisible()
  await item(page, 'Servilletas').click()
  expect(servicios.escrituras).toEqual([])

  await servicios.volver()
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect.poll(() => servicios.escrituras.length).toBe(7)
  await expect(page.getByText(/para subir/)).toBeHidden()
  // La estaba usando: no se la cambia sola.
  await page.getByRole('button', { name: 'Abrir Antojo' }).click()
  await expect(navegacion(page)).toBeVisible()
  await expect(item(page, 'Servilletas')).toBeChecked()

  expect(servicios.items).toHaveLength(6)
  expect(servicios.items.every((i) => i.tachado_en !== null)).toBe(true)
  expect(new Set(servicios.escrituras).size).toBe(7)
})

test('si no la tocó, al volver la red entra sola a donde iba', async ({ page, servicios }) => {
  await primeraVisita(page)
  await servicios.cortar()
  await page.goto('/ajustes')
  await expect(page.getByRole('heading', { level: 1, name: 'Compras' })).toBeVisible()
  await servicios.volver()
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(page.getByRole('heading', { level: 1, name: 'Ajustes' })).toBeVisible()
})

test('en el service worker no queda nada de la base ni de la cuenta, y la app guardada conserva la CSP', async ({
  page,
  servicios,
}) => {
  await primeraVisita(page, '/compras')
  const guardado = await page.evaluate(async () => {
    const urls: string[] = []
    for (const nombre of await caches.keys()) {
      urls.push(...(await (await caches.open(nombre)).keys()).map((p) => p.url))
    }
    return {
      nombres: await caches.keys(),
      origenes: [...new Set(urls.map((u) => new URL(u).origin))],
    }
  })
  expect(guardado).toEqual({ nombres: ['antojo-pwa-v1'], origenes: [new URL(page.url()).origin] })

  await servicios.cortar()
  const respuesta = await page.reload()
  expect(respuesta?.fromServiceWorker()).toBe(true)
  expect(respuesta?.headers()['content-security-policy']).toContain("script-src 'self'")
})

test('sin sesión de verdad no muestra la lista, aunque esté guardada', async ({
  page,
  servicios,
}) => {
  await primeraVisita(page)
  servicios.conSesion = false
  await page.goto('/compras')
  await expect(page.getByRole('heading', { name: 'Guarnold ID' })).toBeVisible()
  await servicios.cortar()
  await page.goto('/compras')
  await expect(page.getByText('No se pudo verificar tu sesión')).toBeVisible()
  await expect(item(page, 'Tomate')).toHaveCount(0)
})
