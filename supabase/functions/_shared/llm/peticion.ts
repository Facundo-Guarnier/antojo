/**
 * El POST a un proveedor, con lo que Claude y Gemini resuelven igual: cancelación, red y cuerpo que
 * ⊥ es JSON. Clasificar un status de error es de cada adapter.
 *
 * OpenRouter ⊥ lo usa a propósito: su archivo se copia suelto a una plantilla.
 */
import { LLMError } from './types.ts'

interface Peticion {
  /** El `provider` de `LLMError`. */
  proveedor: string
  /** El nombre para los mensajes de log. */
  marca: string
  url: string
  /** Se tacha de todo mensaje: un error de red o el cuerpo del proveedor podrían repetirla. */
  apiKey: string
  headers: Record<string, string>
  body: unknown
  signal?: AbortSignal
}

export type RespuestaPeticion =
  { ok: true; datos: unknown } | { ok: false; status: number; cuerpo: string; mensaje: string }

export async function pedirJson(p: Peticion): Promise<RespuestaPeticion> {
  const tachar = (texto: string) => texto.split(p.apiKey).join('***')
  const cancelada = () =>
    new LLMError({
      kind: 'canceled',
      provider: p.proveedor,
      message: `La consulta a ${p.marca} la canceló el llamador`,
    })

  let respuesta: Response
  try {
    respuesta = await fetch(p.url, {
      method: 'POST',
      headers: { ...p.headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(p.body),
      signal: p.signal,
    })
  } catch (e) {
    if (p.signal?.aborted) throw cancelada()
    throw new LLMError({
      kind: 'network',
      provider: p.proveedor,
      message: e instanceof Error ? tachar(e.message) : `Fallo de red hablando con ${p.marca}`,
    })
  }

  if (!respuesta.ok) {
    let cuerpo = ''
    try {
      cuerpo = await respuesta.text()
    } catch {
      /* el cuerpo es opcional: el status ya alcanza para clasificar */
    }
    // El mensaje es para el LOG, ⊥ para el usuario: el cuerpo puede traer el prompt.
    const recorte = tachar(cuerpo).slice(0, 500)
    return {
      ok: false,
      status: respuesta.status,
      cuerpo,
      mensaje: `${p.marca} respondió ${respuesta.status}${recorte ? `: ${recorte}` : ''}`,
    }
  }

  try {
    return { ok: true, datos: await respuesta.json() }
  } catch {
    if (p.signal?.aborted) throw cancelada()
    throw new LLMError({
      kind: 'malformed_response',
      provider: p.proveedor,
      message: `${p.marca} devolvió 200 con un cuerpo que ⊥ es JSON`,
    })
  }
}

export function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor)
}
