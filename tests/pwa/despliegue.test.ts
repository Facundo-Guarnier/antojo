import type { Page } from '@playwright/test'
import { compilar, esconderArchivos } from './servidor'
import { CUENTA, esperarServiceWorker, expect, test } from './servicios'

const tomate = (page: Page) => page.getByRole('checkbox', { name: /Tomate/ })
const hayEnEspera = (page: Page) =>
  page.evaluate(async () => Boolean((await navigator.serviceWorker.getRegistration())?.waiting))
/** Pide la versión nueva y espera a que la instalación termine, bien o mal. */
const actualizar = (page: Page) =>
  page.evaluate(async () => {
    const registro = await navigator.serviceWorker.getRegistration()
    await registro?.update().catch(() => {})
    while (registro?.installing) await new Promise((seguir) => setTimeout(seguir, 100))
  })

for (const como of ['al abrir la app', 'al instalarse por atrás'] as const) {
  test(`la señal se corta a mitad de una versión nueva, ${como}: sin red sigue la anterior`, async ({
    page,
    servicios,
  }) => {
    test.setTimeout(240_000)
    await page.goto('/compras')
    await esperarServiceWorker(page)
    await expect(tomate(page)).toBeVisible()
    await expect
      .poll(() => page.evaluate((c) => localStorage.getItem(`antojo:lista:${c}:copia`), CUENTA))
      .toBeTruthy()

    compilar(`9999.12.30-b${Date.now() % 100000}`)
    const mostrarArchivos = esconderArchivos()
    try {
      if (como === 'al abrir la app') await page.goto('/compras')
      await actualizar(page)
      expect(await hayEnEspera(page)).toBe(false)
      await servicios.cortar()
      await page.goto('/compras')
      await expect(tomate(page)).toBeVisible()
    } finally {
      mostrarArchivos()
    }

    await servicios.volver()
    await actualizar(page)
    expect(await hayEnEspera(page)).toBe(true)
  })
}
