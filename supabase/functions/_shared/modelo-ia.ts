/** Qué modelo se usa, con la clave de quién, y la llamada con su tope de tiempo. */
import type { Sesion } from './base.ts'
import { descifrarClave } from './cifrado.ts'
import { desdeLLMError, ErrorDeFuncion, errorInterno } from './errores.ts'
import { LLMError, type LLMProvider, type LLMRequest, type LLMResult } from './llm/types.ts'
import { conectar, esProveedor, nombreDe, type ProveedorIA } from './proveedores-ia.ts'

/** Menos que los 90 s que espera la app. */
export const TOPE_DE_LA_IA_MS = 60_000

export interface ModeloListo {
  id: string
  modelo: string
  proveedor: ProveedorIA
  llm: LLMProvider
}

/** `id` null = el predeterminado. Uno que no es de la persona es `SIN_MODELO`: no se usa otro en silencio. */
export async function prepararModelo(
  sesion: Sesion,
  id: string | null,
  claveMaestra: string
): Promise<ModeloListo> {
  const propio = `dueno=eq.${sesion.dueno}`
  const cual = id === null ? 'predeterminado=is.true' : `id=eq.${id}`
  const [fila] = await sesion.pedir(
    `modelos_ia?select=id,proveedor,modelo&${propio}&${cual}&limit=1`
  )
  if (!fila) {
    throw new ErrorDeFuncion(
      'SIN_MODELO',
      400,
      id === null
        ? 'Falta elegir un modelo de IA. Elegilo en Ajustes.'
        : 'Ese modelo ya no está en tu lista. Elegí otro en Ajustes.'
    )
  }
  const { proveedor } = fila
  if (!esProveedor(proveedor)) throw errorInterno('proveedor desconocido en modelos_ia')

  const [clave] = await sesion.pedir(
    `claves_ia?select=cifrada&${propio}&proveedor=eq.${proveedor}&limit=1`
  )
  if (!clave) {
    throw new ErrorDeFuncion(
      'SIN_CLAVE',
      400,
      `Falta tu clave de ${nombreDe(proveedor)}. Cargala en Ajustes.`
    )
  }
  const clara = await descifrarClave(
    String(clave.cifrada),
    { dueno: sesion.dueno, proveedor },
    claveMaestra
  )
  return {
    id: String(fila.id),
    modelo: String(fila.modelo),
    proveedor,
    llm: conectar(proveedor, clara),
  }
}

export async function consultar(
  { llm, modelo, proveedor }: ModeloListo,
  pedido: Omit<LLMRequest, 'model' | 'signal' | 'sinRecopilacion'>,
  cancelacion: AbortSignal
): Promise<LLMResult> {
  const tope = AbortSignal.timeout(TOPE_DE_LA_IA_MS)
  try {
    return await llm.complete({
      ...pedido,
      model: modelo,
      sinRecopilacion: true,
      signal: AbortSignal.any([tope, cancelacion]),
    })
  } catch (e) {
    // Primero la cancelación: un corte a mitad de la respuesta llega con otro nombre.
    if (cancelacion.aborted) throw new ErrorDeFuncion('canceled', 499, 'Se canceló.')
    // No es `canceled`: la app no muestra nada cuando cancela la persona.
    if (tope.aborted) {
      throw new ErrorDeFuncion(
        'network',
        504,
        `${nombreDe(proveedor)} tardó demasiado en contestar. Probá de nuevo o con otro modelo.`,
        'tope de tiempo'
      )
    }
    if (e instanceof LLMError) throw desdeLLMError(e, nombreDe(proveedor))
    throw e
  }
}
