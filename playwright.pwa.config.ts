import { defineConfig, devices } from '@playwright/test'

// Antes de importar `servidor`, que lo lee al cargarse. Los procesos de las pruebas ya lo traen puesto.
if (!process.env.PWA_PUERTO) {
  const { puertoLibre, PUERTO_BASE } = await import('./tests/pwa/puerto')
  process.env.PWA_PUERTO = String(await puertoLibre(PUERTO_BASE))
}
const { BASE } = await import('./tests/pwa/servidor')

/**
 * La app instalable y sin conexión, contra el build: en desarrollo no hay service worker. No usa ninguna base. Aparte de
 * `playwright.config.ts` porque estas pruebas apagan el server y compilan otra versión en el medio.
 */
export default defineConfig({
  testDir: './tests/pwa',
  testMatch: '**/*.test.ts',
  globalSetup: './tests/pwa/preparar.ts',
  outputDir: 'node_modules/.pwa/resultados',
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  // Un reintento taparía lo que se mide: que ande desde la primera visita.
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  use: {
    ...devices['Pixel 7'],
    viewport: { width: 390, height: 844 },
    baseURL: BASE,
    locale: 'es-AR',
    timezoneId: 'America/Argentina/Buenos_Aires',
    trace: 'retain-on-failure',
    // Ningún otro nombre se puede resolver, por si un pedido se escapara de `servicios.ts`.
    launchOptions: { args: ['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1'] },
  },
})
