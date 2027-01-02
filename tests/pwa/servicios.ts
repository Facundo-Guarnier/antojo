import { expect, test as base, type Page, type Request, type Route } from '@playwright/test'
import { URL_PUBLICADA } from '../e2e/apoyo/publicado'
import { apagarPreview, asegurarPreview, BASE, URL_DE_LA_CUENTA } from './servidor'

export const CUENTA = 'cuenta-inventada'
type Fila = Record<string, unknown> & { id: string }

const fila = (id: string, nombre: string, rubro: string, gramos: number): Fila => ({
  id,
  origen: 'plan',
  nombre,
  rubro,
  gramos,
  unidades: null,
  unidad: null,
  cocido: false,
  cantidad: null,
  tachado_en: null,
  tachado_gramos: null,
  quitado: false,
  created_at: '2026-03-09T12:00:00Z',
})

/** Guarnold ID y la base, de mentira y en memoria. Cortar la red es que no conteste nadie, tampoco el sitio. */
export class Servicios {
  items: Fila[] = [
    fila('a1', 'Tomate', 'verduleria', 600),
    fila('a2', 'Cebolla', 'verduleria', 300),
    fila('a3', 'Arroz', 'almacen', 500),
    fila('a4', 'Lentejas', 'almacen', 250),
    fila('a5', 'Leche', 'lacteos', 1000),
  ]
  conSesion = true
  /** Lo que se escribió en la lista, en orden. */
  escrituras: string[] = []
  private cortada = false

  async cortar() {
    this.cortada = true
    await apagarPreview()
  }

  async volver() {
    await asegurarPreview()
    this.cortada = false
  }

  atender = async (ruta: Route) => {
    if (this.cortada) return ruta.abort('internetdisconnected')
    const pedido = ruta.request()
    const url = new URL(pedido.url())
    const cabeceras = {
      'access-control-allow-origin': BASE,
      'access-control-allow-credentials': 'true',
      'access-control-allow-headers':
        '*, authorization, content-type, apikey, prefer, accept-profile, content-profile, x-client-info, x-retry-count',
      'access-control-allow-methods': '*, PATCH, DELETE, POST, GET',
    }
    if (pedido.method() === 'OPTIONS') return ruta.fulfill({ status: 204, headers: cabeceras })
    const [status, cuerpo] =
      url.origin === URL_DE_LA_CUENTA ? this.cuenta(url) : this.base(pedido, url)
    if (typeof cuerpo === 'string') {
      return ruta.fulfill({ status, contentType: 'text/html', body: cuerpo })
    }
    return ruta.fulfill({ status, headers: cabeceras, json: cuerpo })
  }

  private cuenta(url: URL): [number, unknown] {
    if (!url.pathname.startsWith('/api/')) return [200, '<!doctype html><h1>Guarnold ID</h1>']
    if (url.pathname === '/api/salir') this.conSesion = false
    if (!this.conSesion) return [url.pathname === '/api/salir' ? 200 : 401, {}]
    const usuario = { id: CUENTA, email: 'ana@ejemplo.com' }
    const expiraEn = Date.now() / 1000 + 600
    return [200, { sesion: { accessToken: 'pase-de-prueba', expiraEn, aal: 'aal1', usuario } }]
  }

  private base(pedido: Request, url: URL): [number, unknown] {
    const donde = url.pathname.replace('/rest/v1/', '')
    if (donde === 'rpc/tengo_acceso' || donde === 'rpc/consintio') return [200, true]
    if (donde === 'listas') {
      const lista = { desde: '2026-03-09', hasta: '2026-03-15', armada_en: '2026-03-09T12:00:00Z' }
      const sola = pedido.headers().accept?.includes('pgrst.object')
      return [200, sola ? lista : [lista]]
    }
    if (donde !== 'lista_items') return [200, []]
    if (pedido.method() === 'GET') return [200, this.items]
    const id = url.searchParams.get('id')?.replace('eq.', '')
    const campos = pedido.postDataJSON() as Partial<Fila> | null
    this.escrituras.push(`${pedido.method()} ${id ?? campos?.nombre}`)
    if (pedido.method() === 'DELETE') this.items = this.items.filter((i) => i.id !== id)
    if (pedido.method() === 'PATCH') {
      this.items = this.items.map((i) => (i.id === id ? { ...i, ...campos } : i))
    }
    if (pedido.method() === 'POST' && !this.items.some((i) => i.id === campos?.id)) {
      this.items.push({ ...fila('', '', 'otros', 0), gramos: null, ...campos } as Fila)
    }
    return [pedido.method() === 'POST' ? 201 : 200, []]
  }
}

export const test = base.extend<{ servicios: Servicios }>({
  servicios: [
    async ({ context }, usar) => {
      const servicios = new Servicios()
      await asegurarPreview()
      await context.route(`${URL_PUBLICADA}/**`, servicios.atender)
      await context.route(`${URL_DE_LA_CUENTA}/**`, servicios.atender)
      await usar(servicios)
    },
    { auto: true },
  ],
})
export { expect }

/** Instalado del todo: `ready` solo dice que hay uno, y guardar los archivos es parte de la instalación. */
export async function esperarServiceWorker(page: Page) {
  const estado = () =>
    page.evaluate(async () => {
      const { active } = await navigator.serviceWorker.ready
      return navigator.serviceWorker.controller ? active?.state : 'sin control'
    })
  await expect.poll(estado, { timeout: 30_000 }).toBe('activated')
}
