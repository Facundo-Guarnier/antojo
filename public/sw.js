/**
 * La marca la reemplaza `version-sw.ts` en el build. En `dev` queda literal, y ⊥ importa: el SW
 * solo se registra bajo `import.meta.env.PROD`.
 *
 * 🔴 ⊥ es cosmetico. El navegador decide que hay actualizacion **comparando este archivo byte a
 * byte** con el que tiene guardado: ⊥ mira el bundle ni los hashes de los chunks. Sin la version
 * adentro, este archivo es IDENTICO en todos los builds y el ciclo de actualizacion nunca arranca.
 * Medido en `tests/pwa/actualizacion.test.ts`: build entero nuevo + `registration.update()` a mano
 * -> 0 actualizaciones detectadas en 30 s.
 */
const VERSION = '__APP_VERSION__'

/**
 * ⚠️ El nombre del cache es CONSTANTE a proposito, y tiene una contra que conviene tener escrita.
 *
 * A favor: el `caches.match` de mas abajo busca en TODOS los caches, y como aca nunca se borra
 * nada, un chunk que la pestania vieja ya bajo **sigue estando** despues de un deploy. Esa es la
 * red que evita que un `import()` diferido de la build anterior se caiga.
 *
 * En contra: el cache **crece sin techo** — un juego de assets por cada build que el usuario haya
 * llegado a cargar. Con una version por pase a `main` (`VERSIONADO.md`) eso es muchos. Poner
 * `antojo-pwa-${VERSION}` lo acotaria, pero el `activate` borraria el cache de la build anterior
 * y volveria a dejar sin chunks a las OTRAS pestanias abiertas. Es una decision distinta, con su
 * propio test, y ⊥ se toma de paso aca.
 */
const CACHE_NAME = 'antojo-pwa-v1'
/** Sin el HTML: ese se guarda al final, ver `precargarShell`. */
const CORE_ASSETS = [
  '/manifest.webmanifest',
  '/tema-inicial.js',
  '/icono.svg',
  '/icono-192.png',
]

/**
 * Propio de Antojo: todos los archivos de esta version, que `version-sw.ts` escribe en el build.
 *
 * Sin conexion hace falta mas que el arranque. El router pide el shell y la pantalla de la direccion abierta ANTES de
 * mostrar nada: si uno no esta, sale un error en vez de la lista de compras guardada. Y cualquier direccion puede ser la que
 * se abra en el super. Los que ya estan en el cache no se vuelven a bajar: el nombre lleva un hash de su contenido.
 */
const ARCHIVOS_DEL_BUILD = '__ARCHIVOS_DEL_BUILD__'.split(' ').filter((a) => a.startsWith('/'))

/** Con una senial muy mala la red no falla: no contesta. Pasado esto se abre la app guardada. */
const ESPERA_DE_LA_RED = 4000

/**
 * Los chunks que el JS de arranque pide con `import()` apenas corre, y que `index.html` no nombra.
 *
 * Desde 2026-12-04 todo lo autenticado (puertas, shell, rutas) vive en un chunk aparte que la
 * entrada pide al cargar, para no pesar en el arranque. Ese pedido sale ANTES de que el SW
 * controle la pagina -> no pasa por el camino de `fetch` y no se cachea: sin esto, la segunda
 * carga sin red servia el HTML y la entrada, y el chunk de la app llegaba vacio. Lo atrapo
 * `tests/pwa/pwa.test.ts` en el CI.
 *
 * Los nombres salen del propio JS de entrada (la lista de dependencias que Vite deja para sus
 * `import()`), por la misma razon que los del HTML: tienen hash de build.
 *
 * ! Un solo nivel. El resto lo cubre ARCHIVOS_DEL_BUILD; esto queda por si esa lista faltara.
 */
const REFERENCIA_A_CHUNK = /assets\/[A-Za-z0-9_.-]+\.(?:js|css)/g

/**
 * Si un archivo se puede guardar: un 200 limpio, y que no sea HTML.
 *
 * `public/_redirects` manda todo lo que no existe a `index.html` con un 200. Un archivo de una versión anterior, que ya
 * no está publicado, vuelve entonces como HTML: guardarlo encima del JS bueno dejaba la app en blanco sin conexión.
 */
function sePuedeGuardar(respuesta) {
  if (!respuesta.ok || respuesta.status !== 200) return false
  return !(respuesta.headers.get('Content-Type') || '').toLowerCase().includes('text/html')
}

/** Si ya está no se vuelve a bajar: el nombre lleva un hash de su contenido. Tira si no se pudo guardar. */
async function guardarArchivo(cache, ruta) {
  if (await cache.match(ruta, { ignoreVary: true })) return
  const respuesta = await fetch(ruta)
  if (!sePuedeGuardar(respuesta)) throw new Error(`No se pudo bajar ${ruta}`)
  await cache.put(ruta, respuesta)
}

/**
 * Cachea el shell Y **los archivos que el shell pide**.
 *
 * Sin esto el offline no funcionaba hasta la TERCERA visita, y nada lo decia. Medido con
 * `tests/pwa/`: el SW se registra en el `load` de `main.tsx`, o sea DESPUES de que el navegador
 * ya bajo `index.html` y sus chunks -> en la primera carga esos pedidos no pasan por el SW y no
 * se cachean. El install guardaba `CORE_ASSETS`, que son 5 archivos y ninguno es JS.
 *
 * Resultado: sin red despues de UNA visita, el SW servia el `index.html` cacheado, el HTML pedia
 * `/assets/index-<hash>.js`, no estaba en el cache, la red no estaba -> **pantalla en blanco**.
 * Todas las piezas de la PWA presentes, y el usuario viendo una app rota en vez de una app
 * offline. Recien en la segunda carga (ya controlada) se cacheaban los chunks.
 *
 * ! los nombres tienen hash de build -> no se pueden poner en una lista fija. Se leen del HTML,
 *   que es la unica fuente que sabe cuales son los de ESTA build.
 *
 * El HTML se guarda recien cuando todos sus archivos estan en el cache, y si falta uno la instalacion falla. El cache lo
 * comparten todas las versiones: con el HTML nuevo guardado y su JS a medio bajar, sin red la app quedaba en blanco aunque la
 * version anterior estuviera entera. Al fallar sigue la anterior, y el navegador lo reintenta: lo que ya bajo queda.
 */
async function precargarShell(cache) {
  const respuesta = await fetch('/index.html', { cache: 'reload' })
  if (!respuesta.ok) throw new Error('No se pudo bajar index.html')

  const html = await respuesta.text()
  const rutas = new Set([
    ...(html.match(/\/assets\/[A-Za-z0-9_.-]+/g) || []),
    ...ARCHIVOS_DEL_BUILD,
  ])
  await Promise.all([...rutas].map((ruta) => guardarArchivo(cache, ruta)))

  // Los chunks que el arranque pide con `import()` (ver REFERENCIA_A_CHUNK). Salen de buscar texto en el JS: uno que no
  // exista no puede trabar la instalacion.
  const diferidos = new Set()
  for (const ruta of rutas) {
    if (!ruta.endsWith('.js') || !html.includes(ruta)) continue
    const guardado = await cache.match(ruta, { ignoreVary: true })
    for (const d of (await guardado.clone().text()).match(REFERENCIA_A_CHUNK) || []) {
      if (!rutas.has('/' + d)) diferidos.add('/' + d)
    }
  }
  await Promise.all([...diferidos].map((ruta) => guardarArchivo(cache, ruta).catch(() => {})))

  // Con las cabeceras del sitio: sin la CSP, la app abierta sin conexion quedaria sin esa proteccion.
  const cabeceras = new Headers(respuesta.headers)
  cabeceras.set('Content-Type', 'text/html; charset=utf-8')
  cabeceras.delete('Content-Encoding')
  cabeceras.delete('Content-Length')
  await cache.put('/index.html', new Response(html, { headers: cabeceras }))
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await cache.addAll(CORE_ASSETS)
      await precargarShell(cache)
    })
  )
  /**
   * 🔴 Aca NO va `self.skipWaiting()`.
   *
   * Con `skipWaiting()` el SW nuevo se activa solo y el `clients.claim()` del `activate` toma **la
   * pestania que el usuario tiene abierta en este momento**. Esa pestania sigue corriendo el JS de
   * la build anterior: el primer `import()` diferido —una ruta `lazy()`, un modal— pide un chunk
   * con el hash viejo, que en el servidor ya ⊥ existe -> pantalla en blanco **en medio de lo que
   * el usuario estaba haciendo**, y con lo ⊥ guardado perdido.
   *
   * Sin esta linea el SW nuevo queda en `waiting` hasta que la app se lo pide por el `message` de
   * abajo. Quien decide cuando se corta es el usuario, que es todo el punto.
   *
   * ⚠️ Esto ⊥ afecta la PRIMERA instalacion: sin worker previo ⊥ hay fase de espera, el SW pasa
   * derecho a `activate` y el `clients.claim()` toma la carga inicial igual. Lo verifica el primer
   * test de `tests/pwa/pwa.test.ts`.
   */
})

/**
 * El unico canal por el que la app le habla al SW.
 *
 * - `SKIP_WAITING`: aplicar la version nueva. Lo manda `useActualizacionPWA` cuando el usuario
 *   toca "Actualizar", ⊥ antes.
 * - `VERSION`: contestar que version es. Lo usa `tests/pwa/actualizacion.test.ts` para distinguir
 *   "hay un SW nuevo esperando" de "el SW nuevo ya se comio la pestania" — dos cosas que desde
 *   afuera se parecen.
 */
self.addEventListener('message', (event) => {
  // Solo la propia app: un mensaje que declara otro origen se descarta.
  if (event.origin && event.origin !== self.location.origin) return
  const tipo = event.data && event.data.type
  if (tipo === 'SKIP_WAITING') self.skipWaiting()
  if (tipo === 'VERSION' && event.ports && event.ports[0]) event.ports[0].postMessage(VERSION)
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
      )
  )
  self.clients.claim()
})

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return

  const request = event.request
  const url = new URL(request.url)

  if (request.mode === 'navigate') {
    // Red primero. La copia para abrir sin red no se toca aca: llega el HTML de una version nueva y la senial se puede cortar
    // antes que su JS. La cambia la instalacion, que corre en cada version porque este archivo lleva su numero y sus archivos.
    const deLaRed = fetch(request)
    const guardada = () => caches.match('/index.html')
    const siTarda = new Promise((seguir) => setTimeout(seguir, ESPERA_DE_LA_RED)).then(guardada)
    event.respondWith(
      // Sin copia guardada no queda otra que esperar a la red.
      Promise.race([deLaRed, siTarda.then((copia) => copia || deLaRed)]).catch(guardada)
    )
    return
  }

  if (url.origin !== self.location.origin) return

  /**
   * `ignoreVary` no es un detalle: sin esto el cache se llena y NO SIRVE.
   *
   * Medido contra un Chromium real: `vite preview` (y cualquier server con CORS) responde los
   * assets con `Vary: Origin`. El `fetch` que hace el SW al precargar no manda `Origin`; el
   * `<script type="module" crossorigin>` del HTML si lo manda. `caches.match` respeta `Vary` ->
   * los dos pedidos NO son el mismo para el Cache API -> devuelve undefined, cae a la red, y sin
   * red el chunk de arranque falla con `ERR_FAILED` y la pantalla queda en blanco.
   *
   * El sintoma manda a buscar al lugar equivocado: el archivo ESTA en el cache, con el nombre
   * correcto, y el cache igual no lo entrega. Se puede ignorar `Vary` porque acá ya solo quedan
   * pedidos del MISMO origen (el early-return de arriba), y el unico `Vary` en juego es `Origin`.
   */
  event.respondWith(
    caches.match(request, { ignoreVary: true }).then((cachedResponse) => {
      const fetchPromise = fetch(request)
        .then((networkResponse) => {
          // Solo un 200 limpio se guarda:
          //  - un 404/500 cacheado se sirve PRIMERO en cada carga posterior (esta estrategia
          //    devuelve lo cacheado y revalida atras) y el CACHE_NAME no cambia nunca, asi que
          //    un chunk que fallo una vez durante un deploy queda roto hasta que el usuario
          //    borre los datos del sitio;
          //  - `cache.put` con un 206 TIRA, y sin duenio: una promesa rechazada por cada request
          //    con `Range`, que es lo que hace cualquier <video> o <audio>.
          if (sePuedeGuardar(networkResponse)) {
            const clone = networkResponse.clone()
            caches
              .open(CACHE_NAME)
              .then((cache) => cache.put(request, clone))
              .catch(() => {})
          }
          return networkResponse
        })
        .catch(() => cachedResponse)

      return cachedResponse || fetchPromise
    })
  )
})
