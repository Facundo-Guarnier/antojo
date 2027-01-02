import type { Page } from '@playwright/test'
import { leerEntorno } from './apoyo/entorno'
import { servirFunctionsDeIA } from './apoyo/ia'
import {
  abrirPlanear,
  abrirRegistrar,
  agregarACompras,
  anotarAOjo,
  armarLista,
  ARROZ,
  cocinarEsto,
  completarEvento,
  configurarIA,
  crearHabitual,
  crearReceta,
  diaDesdeHoy,
  empezar,
  enLaHeladera,
  expectListaSubida,
  irA,
  planearAOjo,
  registrado,
  renglonDeCompra,
} from './apoyo/pasos'
import { expect, test } from './apoyo/prueba'
import { URL_PUBLICADA } from './apoyo/publicado'

/**
 * El build, servido con las cabeceras de `public/_headers`. La CSP nombra la base de producción, así que la app se
 * compila con esa URL y los pedidos se contestan acá con la base local. Por si alguno se escapara, el navegador no puede
 * resolver ningún otro nombre.
 *
 * El service worker queda prendido, como en producción: no atiende lo de otro origen, así que `page.route` sigue viendo esos
 * pedidos. Si empezara a atenderlos no se resolvería el nombre, y esto fallaría.
 */
test.use({
  launchOptions: { args: ['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost'] },
})

declare global {
  interface Window {
    violaciones: string[]
  }
}

const { URL_LOCAL } = await leerEntorno()

test.beforeEach(async ({ page }) => {
  await page.route(`${URL_PUBLICADA}/**`, async (ruta) => {
    const pedido = ruta.request()
    const respuesta = await fetch(pedido.url().replace(URL_PUBLICADA, URL_LOCAL), {
      method: pedido.method(),
      headers: await pedido.allHeaders().then(soloLasDeLaApp),
      body: pedido.postDataBuffer() as BodyInit | null,
    })
    const cabeceras = Object.fromEntries(respuesta.headers)
    delete cabeceras['content-encoding']
    delete cabeceras['content-length']
    await ruta.fulfill({
      status: respuesta.status,
      headers: { ...cabeceras, 'access-control-allow-origin': '*' },
      body: Buffer.from(await respuesta.arrayBuffer()),
    })
  })
  await page.addInitScript(() => {
    window.violaciones = JSON.parse(sessionStorage.getItem('violaciones') ?? '[]') as string[]
    document.addEventListener('securitypolicyviolation', (e) => {
      window.violaciones.push(`${e.effectiveDirective}: ${e.blockedURI}`)
      sessionStorage.setItem('violaciones', JSON.stringify(window.violaciones))
    })
  })
})

function soloLasDeLaApp(todas: Record<string, string>) {
  const propias =
    /^(apikey|authorization|content-type|accept|prefer|range|x-|accept-profile|content-profile)/
  return Object.fromEntries(Object.entries(todas).filter(([nombre]) => propias.test(nombre)))
}

const violaciones = (page: Page) => page.evaluate(() => window.violaciones)

test('con la CSP de producción se puede usar todo, sin ninguna violación', async ({
  page,
  cuenta,
}) => {
  const errores: string[] = []
  page.on('pageerror', (e) => errores.push(e.message))
  const respuesta = await page.goto('/entrar')
  expect(respuesta?.headers()).toMatchObject({
    'content-security-policy': expect.stringContaining("script-src 'self';"),
    'x-frame-options': 'DENY',
  })

  await empezar(page, cuenta)
  await crearHabitual(page, 'Arroz con lentejas')
  await irA(page, 'Hoy')
  const hoja = await abrirRegistrar(page)
  await hoja.getByRole('button', { name: 'Arroz con lentejas' }).click()
  await expect(registrado(page, 'Arroz con lentejas')).toBeVisible()
  await anotarAOjo(page, 'Empanadas')
  await irA(page, 'Semana')
  await planearAOjo(page, 'Sopa planeada')
  await page.goto('/eventos/nuevo')
  await completarEvento(page, { tipo: 'Reunión', criterios: ['liviano'] })

  await crearReceta(page, 'Guiso de arroz', {
    rinde: 4,
    ingredientes: [{ buscar: 'arroz', nombre: ARROZ, gramos: 600 }],
  })
  await irA(page, 'Semana')
  const planear = await abrirPlanear(page)
  await planear.getByRole('tab', { name: 'Recetas' }).click()
  await planear.getByRole('button', { name: 'Guiso de arroz' }).click()
  await expect(planear).toBeHidden()
  await irA(page, 'Compras')
  await armarLista(page, { desde: diaDesdeHoy(0), hasta: diaDesdeHoy(1) })
  await expect(renglonDeCompra(page, 'Arroz blanco')).toBeVisible()
  await agregarACompras(page, 'Servilletas')
  await expectListaSubida(page)
  await irA(page, 'Comidas')
  await page.getByRole('tab', { name: 'Recetas' }).click()
  await page.getByRole('link', { name: 'Guiso de arroz' }).click()
  await cocinarEsto(page)
  await page.goto('/comidas?pestana=recetas')
  await enLaHeladera(page, 'Guiso de arroz')
    .getByRole('button', { name: /^Comí una porción/ })
    .click()
  await expect(enLaHeladera(page, 'Guiso de arroz')).toContainText('Quedan 3 porciones')

  await servirFunctionsDeIA(page)
  await configurarIA(page)
  await page.getByRole('button', { name: /^Probar/ }).click()
  await expect(page.getByText('Funciona.')).toBeVisible()

  await irA(page, 'Ajustes')
  await page.getByRole('button', { name: /tema/i }).first().click()
  await page.keyboard.press('Escape')
  const bajada = page.waitForEvent('download')
  await page.getByRole('button', { name: /^Exportar/ }).click()
  expect((await bajada).suggestedFilename()).toMatch(/\.json$/)

  // Todo lo de arriba fue con el service worker a cargo de la página.
  expect(await page.evaluate(() => navigator.serviceWorker.controller?.state)).toBe('activated')
  expect(await violaciones(page)).toEqual([])
  expect(errores).toEqual([])

  // Lo que la política no permite sí se detecta: el vacío de arriba significa algo.
  await page.evaluate(() => fetch('https://otro-sitio.example/').catch(() => null))
  await expect.poll(() => violaciones(page)).toEqual(['connect-src: https://otro-sitio.example/'])
})
