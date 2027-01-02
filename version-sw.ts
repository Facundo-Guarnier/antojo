import type { Plugin } from 'vite'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

/**
 * La marca que `public/sw.js` lleva escrita y este plugin reemplaza en el build.
 *
 * Es el mismo nombre que la clave de `define` en `vite.config.ts`, a propósito — pero ⊥ es la misma
 * mecánica: `public/` se copia **verbatim**, ⊥ pasa por el bundler ∴ `define` ⊥ lo toca. De ahí
 * este plugin.
 */
export const MARCA_VERSION = '__APP_VERSION__'

/** Donde van los archivos que el service worker guarda al instalarse. */
export const MARCA_ARCHIVOS = '__ARCHIVOS_DEL_BUILD__'

/** El código, los estilos y la letra latina. Los mapas y los otros alfabetos no hacen falta sin conexión. */
const SE_GUARDA = /\.(?:js|css)$|-latin-wght-normal-[\w-]+\.woff2$/

/**
 * Escribe la versión del build adentro de `dist/sw.js`.
 *
 * ## Por qué existe (medido, ⊥ deducido)
 *
 * El navegador decide que hay una actualización **comparando el `sw.js` byte a byte** con el que
 * tiene guardado. ⊥ mira el bundle, ⊥ mira los hashes de los chunks, ⊥ mira el `index.html`.
 *
 * Un `sw.js` estático copiado de `public/` es **idéntico en todos los builds** ∴ el ciclo de
 * actualización del service worker **nunca arranca**. Medido en el piloto con
 * `tests/pwa/actualizacion.test.ts`: build nuevo entero, todos los chunks con hash distinto,
 * `registration.update()` pedido a mano → **0 actualizaciones detectadas en 30 s**.
 *
 * 🔴 Y esto ⊥ es "una mejora": es lo que hace que el aviso de versión nueva **pueda existir**. Sin
 * esta línea, todo lo que se construya encima (el hook, el toast, el `waiting`) es código muerto
 * que ⊥ se ejecuta jamás, y que además **da verde en cualquier revisión por lectura**.
 *
 * ## Por qué falla fuerte en vez de saltear
 *
 * Un plugin que ⊥ encuentra la marca y sigue de largo deja un `sw.js` sin versión — o sea, el bug
 * de arriba de vuelta, en silencio y con el aparato de actualización ya instalado y aparentando
 * funcionar. 🔗 `guarnold-hub/base-proyectos/docs/principles/chequeos-que-mienten.md`.
 */
export function inyectarVersionEnSW(version: string): Plugin {
  let salida = 'dist'
  return {
    name: 'inyectar-version-en-sw',
    apply: 'build',
    // `post`: la copia de `public/` la hace Vite al final del build. Sin esto el plugin puede
    // correr ANTES de que `dist/sw.js` exista.
    enforce: 'post',
    // Los E2E compilan en otra carpeta.
    configResolved(config) {
      salida = resolve(config.root, config.build.outDir)
    },
    closeBundle() {
      const destino = resolve(salida, 'sw.js')

      let codigo: string
      try {
        codigo = readFileSync(destino, 'utf8')
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
        throw new Error(
          `[version-sw] ⊥ existe ${destino}. El service worker ! vivir en \`public/sw.js\` para ` +
            `que el build lo copie. Sin él la app se despacha sin PWA y nada más lo avisa.`
        )
      }

      if (!codigo.includes(MARCA_VERSION)) {
        throw new Error(
          `[version-sw] \`sw.js\` ⊥ contiene la marca ${MARCA_VERSION}. Sin versión adentro, el ` +
            `\`sw.js\` es byte-idéntico entre builds y el navegador ⊥ detecta NUNCA una versión ` +
            `nueva: el aviso de actualización queda instalado y muerto.`
        )
      }

      if (!codigo.includes(MARCA_ARCHIVOS)) {
        throw new Error(
          `[version-sw] \`sw.js\` no tiene la marca ${MARCA_ARCHIVOS}. Sin la lista de archivos, la app ` +
            `abre sin conexión solo en las pantallas que ya se visitaron.`
        )
      }
      const archivos = readdirSync(resolve(salida, 'assets')).filter((a) => SE_GUARDA.test(a))

      writeFileSync(
        destino,
        codigo
          .replaceAll(MARCA_VERSION, version)
          .replaceAll(MARCA_ARCHIVOS, archivos.map((a) => `/assets/${a}`).join(' '))
      )
    },
  }
}
