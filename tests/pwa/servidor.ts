import { execSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { URL_PUBLICADA } from '../e2e/apoyo/publicado'
import { estaLibre, HOST, PUERTO_BASE } from './puerto'

/** Lo resuelve `playwright.pwa.config.ts` (el primero libre) y lo heredan los procesos de las pruebas. */
const PUERTO = Number(process.env.PWA_PUERTO ?? PUERTO_BASE)
export const BASE = `http://${HOST}:${PUERTO}`
export const URL_DE_LA_CUENTA = 'https://id.guarnold.com.ar'

/** Aparte de `dist/`, y donde git no lo ve. */
const CARPETA = 'node_modules/.pwa'
const SALIDA = `${CARPETA}/dist`
const PID = join(process.cwd(), CARPETA, 'servidor.pid')

/**
 * Compilada como en producción: con la base y el Guarnold ID que nombra la CSP. Ningún pedido sale a internet, los contesta
 * `servicios.ts`.
 */
export function compilar(version?: string) {
  execSync(`npx vite build --outDir ${SALIDA} --emptyOutDir --logLevel warn`, {
    stdio: 'inherit',
    env: {
      ...process.env,
      VITE_SUPABASE_URL: URL_PUBLICADA,
      VITE_SUPABASE_PUBLISHABLE_KEY: 'clave-de-prueba',
      VITE_CUENTA_URL: URL_DE_LA_CUENTA,
      ...(version ? { APP_VERSION: version } : {}),
    },
  })
}

/** El despliegue a medio llegar: el HTML baja y sus archivos no. Devuelve cómo volver a ponerlos. */
export function esconderArchivos() {
  const guardados = `${CARPETA}/assets-escondidos`
  rmSync(guardados, { recursive: true, force: true })
  renameSync(`${SALIDA}/assets`, guardados)
  return () => renameSync(guardados, `${SALIDA}/assets`)
}

/**
 * Lo arranca este archivo y no el `webServer` de Playwright para poder apagarlo desde una prueba: `setOffline` no corta los
 * pedidos que salen por el service worker.
 */
async function arrancarPreview() {
  // Con el puerto ocupado contestaría el server de otra sesión.
  if (!(await estaLibre(PUERTO))) throw new Error(`PWA: el puerto ${PUERTO} ya está ocupado`)
  const vite = join(process.cwd(), 'node_modules', 'vite', 'bin', 'vite.js')
  const opciones = ['--outDir', SALIDA, '--host', HOST, '--port', String(PUERTO), '--strictPort']
  const hijo = spawn(process.execPath, [vite, 'preview', ...opciones], {
    stdio: 'ignore',
    detached: process.platform !== 'win32',
  })
  hijo.unref()
  mkdirSync(join(process.cwd(), CARPETA), { recursive: true })
  writeFileSync(PID, String(hijo.pid))
  await esperarPuerto(true, 60_000)
}

/** El PID guardado es la marca de que está prendido. */
export async function asegurarPreview() {
  if (!existsSync(PID)) await arrancarPreview()
}

/** No vuelve hasta que deja de contestar: si no, «sin red» sería una carrera. */
export async function apagarPreview() {
  if (!existsSync(PID)) return
  const pid = Number(readFileSync(PID, 'utf8'))
  rmSync(PID, { force: true })
  try {
    process.kill(pid)
  } catch {
    return
  }
  await esperarPuerto(false, 20_000)
}

async function esperarPuerto(vivo: boolean, limite: number) {
  const hasta = Date.now() + limite
  while (Date.now() < hasta) {
    const responde = await fetch(BASE).then(
      () => true,
      () => false
    )
    if (responde === vivo) return
    await new Promise((seguir) => setTimeout(seguir, 250))
  }
  throw new Error(`PWA: el preview no llegó a estar ${vivo ? 'arriba' : 'abajo'}`)
}
