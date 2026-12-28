import { randomBytes } from 'node:crypto'
import type { Entorno } from '../../supabase/functions/_shared/pedido.ts'
import { guardarClaveIA } from '../../supabase/functions/guardar-clave-ia/guardar.ts'
import { interpretarComida } from '../../supabase/functions/interpretar-comida/interpretar.ts'
import { probarModeloIA } from '../../supabase/functions/probar-modelo-ia/probar.ts'

/**
 * Las edge functions de verdad, corriendo en este proceso contra la base local. La base compartida solo publica las
 * functions de `guarnold-id`. Lo único de mentira es el proveedor de IA: ningún pedido sale a internet.
 */

/** Partida para que los buscadores de secretos no la confundan con una de verdad. */
export const CLAVE_DE_MENTIRA = ['clave', 'inventada', 'para', 'pruebas', 'wxyz'].join('-')
export const MODELO = 'modelo-de-prueba'

const FUNCTIONS: Record<string, (req: Request, entorno: Entorno) => Promise<Response>> = {
  'guardar-clave-ia': guardarClaveIA,
  'probar-modelo-ia': probarModeloIA,
  'interpretar-comida': interpretarComida,
}

// Una por proceso: lo cifrado en una corrida no se puede leer en otra.
const CLAVE_MAESTRA = randomBytes(32).toString('base64')

export function llamarFunction(
  req: Request,
  { url, claveAnonima }: Pick<Entorno, 'url' | 'claveAnonima'>
): Promise<Response> {
  const nombre = new URL(req.url).pathname.split('/').pop() ?? ''
  const atender = FUNCTIONS[nombre]
  if (!atender) throw new Error(`No hay una function «${nombre}»`)
  return atender(req, { url, claveAnonima, claveMaestra: CLAVE_MAESTRA, origenes: [] })
}

export interface PedidoAlProveedor {
  url: string
  cabeceras: Headers
  /** Todo lo que se le mandó, como texto. */
  cuerpo: string
}

export type Proveedor = (pedido: PedidoAlProveedor) => Response | Promise<Response>

/** Lo que contesta Claude cuando llama a la herramienta. */
export const anota = (items: unknown[]) =>
  Response.json({
    content: [{ type: 'tool_use', id: 't1', name: 'anotar_comidas', input: { items } }],
    stop_reason: 'tool_use',
    model: MODELO,
  })

/** El número de un alimento, y el de una de sus porciones, en la lista que recibió el modelo. */
export function numerosDe(
  { cuerpo }: PedidoAlProveedor,
  nombre: string,
  porcion?: string
): { alimento: number; porcion?: number } {
  const renglon = cuerpo
    .split('\\n')
    .map((r) => /^(\d+)\. (.+) \((?:crudo|cocido|listo)\)(?: \| (.*))?$/.exec(r.split('"')[0]))
    .find((r) => r?.[2] === nombre)
  if (!renglon) throw new Error(`«${nombre}» no está en la lista que se mandó`)
  if (porcion === undefined) return { alimento: Number(renglon[1]) }
  const numerada = (renglon[3] ?? '').split('; ').find((p) => p.replace(/^\d+ /, '') === porcion)
  if (!numerada) throw new Error(`«${nombre}» no tiene «${porcion}»: ${renglon[3]}`)
  return { alimento: Number(renglon[1]), porcion: Number.parseInt(numerada, 10) }
}

/** Contesta bien la prueba de un modelo y, a cualquier otro texto, una lista vacía. */
export const proveedorQueAnda: Proveedor = (pedido) =>
  anota(
    pedido.cuerpo.includes('comí dos manzanas')
      ? [{ fragmento: 'dos manzanas', ...numerosDe(pedido, 'Manzana', 'unidad'), cantidad: 2 }]
      : []
  )

const deVerdad = globalThis.fetch
let contesta: Proveedor | null = null

/** Desde acá, lo que vaya a un proveedor lo contesta `proveedor`. Devuelve lo que se le pidió. */
export function simularProveedor(proveedor: Proveedor): PedidoAlProveedor[] {
  const pedidos: PedidoAlProveedor[] = []
  contesta = (pedido) => {
    pedidos.push(pedido)
    return proveedor(pedido)
  }
  globalThis.fetch = async (entrada, init) => {
    const url = entrada instanceof Request ? entrada.url : String(entrada)
    if (new URL(url).hostname === '127.0.0.1') return deVerdad(entrada, init)
    if (!contesta) throw new Error('No hay un proveedor simulado')
    return contesta({
      url,
      cabeceras: new Headers(init?.headers),
      cuerpo: String(init?.body ?? ''),
    })
  }
  return pedidos
}
