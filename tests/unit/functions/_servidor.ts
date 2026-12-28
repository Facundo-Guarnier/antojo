import { vi } from 'vitest'
import type { Entorno } from '../../../supabase/functions/_shared/pedido.ts'

/** Un Supabase y unos proveedores de mentira detrás de `fetch`, con lo que las functions usan de cada uno. */

export const ANA = '11111111-1111-4111-8111-111111111111'
export const BETO = '22222222-2222-4222-8222-222222222222'
export const PASE_DE_ANA = 'pase-de-ana'
export const ORIGEN = 'https://antojo.ejemplo.test'
/** 32 bytes fijos: solo existe en las pruebas. */
export const MAESTRA = Buffer.alloc(32, 7).toString('base64')
/** Partida para que los buscadores de secretos no la confundan con una de verdad. */
export const CLAVE = ['clave', 'inventada', 'para', 'pruebas', 'wxyz'].join('-')

export const ENTORNO: Entorno = {
  url: 'https://base.ejemplo.test',
  claveAnonima: 'anonima-de-prueba',
  claveMaestra: MAESTRA,
  origenes: `https://otro.ejemplo.test, ${ORIGEN}`,
}

export const ID_MODELO = '33333333-3333-4333-8333-333333333333'

export const CATALOGO = [
  {
    id: 'aaaaaaaa-0000-4000-8000-000000000001',
    nombre: 'Arroz blanco, cocido',
    estado: 'cocido',
    porciones: [
      { id: 'bbbbbbbb-0000-4000-8000-000000000001', nombre: 'taza' },
      { id: 'bbbbbbbb-0000-4000-8000-000000000002', nombre: 'plato' },
    ],
  },
  {
    id: 'aaaaaaaa-0000-4000-8000-000000000002',
    nombre: 'Huevo, hervido',
    estado: 'cocido',
    porciones: [{ id: 'bbbbbbbb-0000-4000-8000-000000000003', nombre: 'unidad' }],
  },
  { id: 'aaaaaaaa-0000-4000-8000-000000000003', nombre: 'Agua', estado: 'listo', porciones: [] },
]

const json = (cuerpo: unknown, status = 200) =>
  new Response(cuerpo === null ? null : JSON.stringify(cuerpo), { status })

export interface Llamada {
  metodo: string
  url: URL
  cabeceras: Headers
  cuerpo: unknown
}

interface Opciones {
  /** Lo que contesta el proveedor de IA. */
  proveedor?: (llamada: Llamada, signal?: AbortSignal | null) => Response | Promise<Response>
  /** Reemplaza la respuesta de una ruta de la base o de Auth: `POST rpc/exigir_escritura`. */
  base?: Record<string, () => Response | Promise<Response>>
  modelos?: Record<string, unknown>[]
  claves?: Record<string, unknown>[]
  catalogo?: unknown[]
}

export function montarServidor({ proveedor, base = {}, modelos, claves, catalogo }: Opciones = {}) {
  const tablas = {
    modelos_ia: modelos ?? [],
    claves_ia: claves ?? [],
    alimentos: catalogo ?? CATALOGO,
  }
  const alProveedor: Llamada[] = []
  const aLaBase: Llamada[] = []

  vi.stubGlobal('fetch', async (entrada: string, init: RequestInit = {}) => {
    const url = new URL(entrada)
    const llamada: Llamada = {
      metodo: init.method ?? 'GET',
      url,
      cabeceras: new Headers(init.headers),
      cuerpo: init.body ? JSON.parse(String(init.body)) : undefined,
    }
    if (url.origin !== ENTORNO.url && !url.origin.startsWith('http://')) {
      alProveedor.push(llamada)
      if (!proveedor) throw new Error('no tenía que llamar al proveedor')
      return proveedor(llamada, init.signal)
    }

    aLaBase.push(llamada)
    const ruta = url.pathname.replace(/^\/(rest|auth)\/v1\//, '')
    const especial = base[`${llamada.metodo} ${ruta}`]
    if (especial) return especial()
    if (llamada.cabeceras.get('Authorization') !== `Bearer ${PASE_DE_ANA}`) return json({}, 403)
    if (ruta === 'user') return json({ id: ANA })
    if (ruta === 'rpc/exigir_escritura') return json(null, 204)

    const p = url.searchParams
    const filas = tablas[ruta as keyof typeof tablas]
    if (!filas) throw new Error(`ruta sin simular: ${ruta}`)
    if (llamada.metodo === 'POST') return json(null, 201)
    if (ruta === 'alimentos') {
      const desde = Number(p.get('offset'))
      return json(filas.slice(desde, desde + Number(p.get('limit'))))
    }
    const encontradas = (filas as Record<string, unknown>[]).filter((f) =>
      [...p].every(([campo, filtro]) => {
        if (filtro.startsWith('eq.')) return f[campo] === filtro.slice(3)
        return filtro === 'is.true' ? f[campo] === true : true
      })
    )
    if (llamada.metodo === 'PATCH') {
      encontradas.forEach((f) => Object.assign(f, llamada.cuerpo))
    }
    return json(encontradas)
  })
  return { alProveedor, aLaBase, tablas }
}

export function pedir(
  cuerpo: unknown,
  { pase = PASE_DE_ANA, origen = ORIGEN, metodo = 'POST', signal }: PedidoDePrueba = {}
): Request {
  return new Request('https://base.ejemplo.test/functions/v1/x', {
    method: metodo,
    headers: {
      ...(pase ? { Authorization: `Bearer ${pase}` } : {}),
      ...(origen ? { Origin: origen } : {}),
    },
    ...(metodo === 'POST'
      ? { body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo) }
      : {}),
    signal,
  })
}

interface PedidoDePrueba {
  pase?: string | null
  origen?: string | null
  metodo?: string
  signal?: AbortSignal
}

/** Lo que contesta Claude cuando llama a la herramienta. */
export const claudeAnota = (argumentos: unknown) =>
  json({
    content: [{ type: 'tool_use', id: 't1', name: 'anotar_comidas', input: argumentos }],
    stop_reason: 'tool_use',
    model: 'modelo-de-prueba',
  })

export const openrouterAnota = (argumentos: unknown) =>
  json({
    choices: [
      {
        message: {
          content: null,
          tool_calls: [
            {
              id: 't1',
              function: { name: 'anotar_comidas', arguments: JSON.stringify(argumentos) },
            },
          ],
        },
        finish_reason: 'tool_calls',
      },
    ],
  })
