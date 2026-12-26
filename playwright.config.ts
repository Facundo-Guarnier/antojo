import { defineConfig, devices } from '@playwright/test'
import { urlDev } from './puerto-dev'
import { leerEntorno } from './tests/e2e/apoyo/entorno'
import { PUERTO_DEL_BUILD, SALIDA_DEL_BUILD, URL_PUBLICADA } from './tests/e2e/apoyo/publicado'

/**
 * E2E contra la base local compartida de guarnold-id (`npm run db:compartido` allá). Levanta dos veces la app:
 *
 * - `vite` en el puerto de siempre: el recorrido completo, en teléfono y en escritorio.
 * - El build, con las cabeceras de `public/_headers`: solo `publicado.spec.ts`.
 *
 * Las variables van por el entorno del proceso, que le gana a un `.env`. Con el puerto ocupado falla: un `npm run dev` ya
 * abierto puede apuntar a otra base.
 */
const { URL_LOCAL, ANON, anfitrionDocker } = await leerEntorno()
// `supa` recuerda el server en un archivo temporal que puede vencer o borrarse a mitad de la corrida. Se lee una vez y los
// procesos de las pruebas lo heredan.
const servidor = anfitrionDocker()
if (servidor) process.env.STACK_SSH = servidor
else if (!process.env.CI) {
  throw new Error('No se sabe en qué server está la base: corré `supa status` en guarnold-id')
}
const variables = { VITE_SUPABASE_PUBLISHABLE_KEY: ANON, VITE_CUENTA_URL: '' }
const PUBLICADO = '**/publicado.spec.ts'
const urlDelBuild = `http://localhost:${PUERTO_DEL_BUILD}`

export default defineConfig({
  testDir: './tests/e2e',
  // Donde git no lo ve: una traza guarda lo que se escribió en pantalla.
  outputDir: 'node_modules/.e2e/resultados',
  fullyParallel: false,
  // De a uno: comparten la base, y el servidor de desarrollo compila mientras atiende.
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: {
    baseURL: urlDev(),
    locale: 'es-AR',
    timezoneId: 'America/Argentina/Buenos_Aires',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'telefono',
      testIgnore: PUBLICADO,
      use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } },
    },
    {
      name: 'escritorio',
      testIgnore: PUBLICADO,
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
    {
      name: 'publicado',
      testMatch: PUBLICADO,
      use: { ...devices['Desktop Chrome'], baseURL: urlDelBuild },
    },
  ],
  webServer: [
    {
      command: 'npx vite',
      url: urlDev(),
      env: { ...variables, VITE_SUPABASE_URL: URL_LOCAL },
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: `npx vite build --outDir ${SALIDA_DEL_BUILD} --emptyOutDir && npx vite preview --outDir ${SALIDA_DEL_BUILD} --port ${PUERTO_DEL_BUILD} --strictPort`,
      url: urlDelBuild,
      env: { ...variables, VITE_SUPABASE_URL: URL_PUBLICADA },
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
})
