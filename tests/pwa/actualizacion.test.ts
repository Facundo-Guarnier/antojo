import type { Page } from '@playwright/test'
import { compilar } from './servidor'
import { esperarServiceWorker, expect, test } from './servicios'

const versionDelSW = (page: Page, cual: 'active' | 'waiting') =>
  page.evaluate(async (objetivo) => {
    const sw = (await navigator.serviceWorker.getRegistration())?.[objetivo]
    if (!sw) return null
    return new Promise<string>((contestar) => {
      const canal = new MessageChannel()
      canal.port1.onmessage = (e) => contestar(e.data as string)
      sw.postMessage({ type: 'VERSION' }, [canal.port2])
    })
  }, cual)

test('una versión nueva espera a que no se esté escribiendo, avisa y recién ahí recarga', async ({
  page,
}) => {
  test.setTimeout(240_000)
  await page.goto('/compras')
  await esperarServiceWorker(page)
  const anterior = await versionDelSW(page, 'active')
  await page.getByLabel('Qué falta').fill('Pan rallado')
  await page.getByRole('heading', { name: 'Compras' }).click()
  await page.evaluate(() => Object.assign(window, { esLaMisma: true }))

  const nueva = `9999.12.31-b${Date.now() % 100000}`
  compilar(nueva)
  await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.update())
  await expect.poll(() => versionDelSW(page, 'waiting'), { timeout: 30_000 }).toBe(nueva)

  // Hay algo escrito sin agregar: ni avisa ni recarga.
  const aviso = page.getByRole('alertdialog', { name: 'Hay una versión nueva' })
  await page.waitForTimeout(5_000)
  await expect(aviso).toBeHidden()
  expect(await versionDelSW(page, 'active')).toBe(anterior)
  await expect(page.getByLabel('Qué falta')).toHaveValue('Pan rallado')

  await page.getByRole('button', { name: 'Agregar', exact: true }).click()
  await page.getByRole('heading', { name: 'Compras' }).click()
  await expect(aviso).toBeVisible()
  expect(await page.evaluate(() => 'esLaMisma' in window)).toBe(true)

  await aviso.getByRole('button', { name: 'Actualizar' }).click()
  await expect.poll(() => versionDelSW(page, 'active').catch(() => null)).toBe(nueva)
  await expect(page.getByRole('checkbox', { name: /Pan rallado/ })).toBeVisible()
  expect(await page.evaluate(() => 'esLaMisma' in window)).toBe(false)
})
