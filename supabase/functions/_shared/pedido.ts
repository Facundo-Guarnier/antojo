/** Lo común a las tres functions: orígenes, sesión, cuerpo y respuestas de error. */
import { abrirSesion, type Sesion } from './base.ts'
import { ErrorDeFuncion, errorInterno, pedidoInvalido } from './errores.ts'

export interface Entorno {
  url: string
  claveAnonima: string
  /** 32 bytes en base64. */
  claveMaestra: string
  /** Separados por comas. */
  origenes: string
}

export interface Contexto {
  sesion: Sesion
  cuerpo: Record<string, unknown>
  entorno: Entorno
  /** Se corta si la persona cancela. */
  signal: AbortSignal
}

/** De sobra para un texto de 500 caracteres o una clave. */
const TOPE_DEL_CUERPO = 10_000

const LOCALHOST = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/

/** Hacia adentro del stack local la URL es `http://`; en producción, siempre `https://`. */
const esLocal = ({ url }: Entorno) => url.startsWith('http://')

export const origenPermitido = (origen: string, entorno: Entorno): boolean =>
  entorno.origenes
    .split(',')
    .map((o) => o.trim())
    .includes(origen) ||
  (esLocal(entorno) && LOCALHOST.test(origen))

async function leerCuerpo(req: Request): Promise<Record<string, unknown>> {
  const invalido = pedidoInvalido('El pedido no es válido.')
  const crudo = await req.text()
  if (crudo.length > TOPE_DEL_CUERPO) throw invalido
  let datos: unknown
  try {
    datos = JSON.parse(crudo)
  } catch {
    // El error de JSON.parse cita el cuerpo, que puede ser una clave.
    throw invalido
  }
  if (typeof datos !== 'object' || datos === null || Array.isArray(datos)) throw invalido
  return datos as Record<string, unknown>
}

function comoErrorDeFuncion(e: unknown): ErrorDeFuncion {
  if (e instanceof ErrorDeFuncion) return e
  // Solo el tipo: el mensaje de un error que nadie previó puede traer cualquier cosa.
  return errorInterno(`sin clasificar: ${e instanceof Error ? e.name : typeof e}`)
}

export async function atender(
  nombre: string,
  req: Request,
  entorno: Entorno,
  hacer: (c: Contexto) => Promise<Record<string, unknown>>
): Promise<Response> {
  const origen = req.headers.get('Origin')
  const permitido = origen === null || origenPermitido(origen, entorno)
  const cabeceras: Record<string, string> = { Vary: 'Origin', 'Cache-Control': 'no-store' }
  if (origen !== null && permitido) {
    cabeceras['Access-Control-Allow-Origin'] = origen
    cabeceras['Access-Control-Allow-Methods'] = 'POST, OPTIONS'
    cabeceras['Access-Control-Allow-Headers'] =
      'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version'
    cabeceras['Access-Control-Max-Age'] = '3600'
  }
  const responder = (cuerpo: Record<string, unknown>, status = 200) =>
    new Response(JSON.stringify(cuerpo), {
      status,
      headers: { ...cabeceras, 'Content-Type': 'application/json' },
    })

  if (req.method === 'OPTIONS') {
    return new Response(null, { status: permitido ? 204 : 403, headers: cabeceras })
  }

  try {
    if (!permitido) {
      throw new ErrorDeFuncion('SIN_ACCESO', 403, 'Este sitio no puede usar Antojo.', 'origen')
    }
    if (req.method !== 'POST') {
      throw new ErrorDeFuncion('bad_request', 405, 'El pedido no es válido.')
    }
    const sesion = await abrirSesion(req.headers.get('Authorization'), entorno)
    const cuerpo = await leerCuerpo(req)
    return responder(await hacer({ sesion, cuerpo, entorno, signal: req.signal }))
  } catch (e) {
    const { code, status, message, pista } = comoErrorDeFuncion(e)
    console.error(`[${nombre}] ${code}${pista ? ` (${pista})` : ''}`)
    return responder({ error: message, code }, status)
  }
}
