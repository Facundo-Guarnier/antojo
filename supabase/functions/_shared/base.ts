/**
 * La base, con el pase de la persona. Sin `service_role`: RLS, acceso a la app, segundo paso y consentimiento los decide la
 * base. Va con `fetch` y no con supabase-js para no importar nada por URL: así se prueba con vitest.
 */
import { ErrorDeFuncion, errorInterno, sinSesion } from './errores.ts'
import type { Entorno } from './pedido.ts'

const TOPE_MS = 15_000
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const esUuid = (valor: unknown): valor is string =>
  typeof valor === 'string' && UUID.test(valor)

interface Opciones {
  metodo?: 'GET' | 'POST' | 'PATCH'
  cuerpo?: unknown
  /** El encabezado `Prefer` de PostgREST. */
  prefiere?: string
}

export interface Sesion {
  /** La cuenta, según Auth. Nunca sale del cuerpo del pedido. */
  dueno: string
  /** `ruta` es relativa a PostgREST. Devuelve las filas, o `[]` si no hay cuerpo. */
  pedir: (ruta: string, opciones?: Opciones) => Promise<Record<string, unknown>[]>
}

async function llamar(url: string, init: RequestInit, paso: string): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(TOPE_MS) })
  } catch {
    throw errorInterno(`${paso}: sin respuesta`)
  }
}

/** Con nombre, los de `antojo.exigir_escritura()`. El mensaje de la base no sale: puede citar la fila. */
async function errorDeLaBase(r: Response, paso: string): Promise<ErrorDeFuncion> {
  const { code, message } = (await r.json().catch(() => ({}))) as {
    code?: unknown
    message?: unknown
  }
  if (r.status === 401) return sinSesion()
  if (code === '42501' && message === 'sin_consentimiento') {
    return new ErrorDeFuncion(
      'SIN_CONSENTIMIENTO',
      403,
      'Falta aceptar el consentimiento. Recargá la app para verlo.'
    )
  }
  if (code === '42501') {
    return new ErrorDeFuncion(
      'SIN_ACCESO',
      403,
      'Tu cuenta no tiene acceso a Antojo, o falta el segundo paso para entrar.'
    )
  }
  return errorInterno(`${paso}: ${r.status} ${typeof code === 'string' ? code : 'sin código'}`)
}

/** Comprueba el pase con Auth y, con la base, que esa cuenta pueda escribir en Antojo y haya consentido. */
export async function abrirSesion(
  autorizacion: string | null,
  { url, claveAnonima }: Entorno
): Promise<Sesion> {
  if (!url || !claveAnonima) throw errorInterno('falta SUPABASE_URL o SUPABASE_ANON_KEY')
  if (!autorizacion || !/^Bearer \S+$/i.test(autorizacion)) throw sinSesion()
  const cabeceras = { apikey: claveAnonima, Authorization: autorizacion }

  const auth = await llamar(`${url}/auth/v1/user`, { headers: cabeceras }, 'auth')
  if (auth.status === 401 || auth.status === 403) throw sinSesion()
  if (!auth.ok) throw errorInterno(`auth: ${auth.status}`)
  const cuenta = (await auth.json().catch(() => null)) as { id?: unknown } | null
  if (!esUuid(cuenta?.id)) throw errorInterno('auth: sin id')

  const sesion: Sesion = {
    dueno: cuenta.id,
    async pedir(ruta, { metodo = 'GET', cuerpo, prefiere } = {}) {
      const paso = `${metodo} ${ruta.split('?')[0]}`
      const r = await llamar(
        `${url}/rest/v1/${ruta}`,
        {
          method: metodo,
          headers: {
            ...cabeceras,
            'Accept-Profile': 'antojo',
            'Content-Profile': 'antojo',
            ...(cuerpo === undefined ? {} : { 'Content-Type': 'application/json' }),
            ...(prefiere ? { Prefer: prefiere } : {}),
          },
          ...(cuerpo === undefined ? {} : { body: JSON.stringify(cuerpo) }),
        },
        paso
      )
      if (!r.ok) throw await errorDeLaBase(r, paso)
      const texto = await r.text().catch(() => {
        throw errorInterno(`${paso}: respuesta cortada`)
      })
      if (!texto) return []
      const filas: unknown = JSON.parse(texto)
      return Array.isArray(filas) ? filas : []
    },
  }
  // Leer no pide consentimiento, así que las policies solas dejarían mandar un texto afuera sin él.
  await sesion.pedir('rpc/exigir_escritura', { metodo: 'POST', cuerpo: {} })
  return sesion
}
