import { httpDeLLMError } from './llm/http.ts'
import type { LLMError, LLMErrorKind } from './llm/types.ts'

export type CodigoDeError =
  | LLMErrorKind
  | 'SIN_CLAVE'
  | 'SIN_MODELO'
  | 'TEXTO_INVALIDO'
  | 'SIN_SESION'
  | 'SIN_ACCESO'
  | 'SIN_CONSENTIMIENTO'
  | 'RESPUESTA_INVALIDA'
  | 'CLAVE_ILEGIBLE'
  /** Falló algo nuestro: la base, Auth o la configuración del servidor. */
  | 'ERROR_INTERNO'

/**
 * Un error que ya sabe qué contestar. `message` es para la persona. `pista` es para el log: nunca lleva lo que escribió la
 * persona, una clave, ni lo que contestaron el proveedor o la base.
 */
export class ErrorDeFuncion extends Error {
  readonly code: CodigoDeError
  readonly status: number
  readonly pista: string | undefined

  constructor(code: CodigoDeError, status: number, mensaje: string, pista?: string) {
    super(mensaje)
    this.name = 'ErrorDeFuncion'
    this.code = code
    this.status = status
    this.pista = pista
  }
}

export const errorInterno = (pista: string) =>
  new ErrorDeFuncion(
    'ERROR_INTERNO',
    500,
    'Algo falló de nuestro lado. Probá de nuevo en un momento.',
    pista
  )

export const sinSesion = () =>
  new ErrorDeFuncion('SIN_SESION', 401, 'Tu sesión venció. Entrá de nuevo.')

export const pedidoInvalido = (mensaje: string) => new ErrorDeFuncion('bad_request', 400, mensaje)

const TEXTO_DE_LA_IA: Record<LLMErrorKind, (proveedor: string) => string> = {
  auth: (p) => `${p} no aceptó tu clave. Revisala en Ajustes.`,
  rate_limit: (p) =>
    `${p} recibió demasiados pedidos seguidos. Esperá un momento y probá de nuevo.`,
  no_credits: (p) => `Tu cuenta de ${p} se quedó sin crédito o llegó a su límite de gasto.`,
  model_not_found: (p) =>
    `${p} no reconoce ese modelo, o tu clave no lo incluye. Revisalo en Ajustes.`,
  unsupported: () => 'Ese modelo no sirve para interpretar comidas. Elegí otro en Ajustes.',
  no_private_provider: () =>
    'Ese modelo no tiene un proveedor que se comprometa a no guardar lo que escribís. Elegí otro en Ajustes.',
  bad_request: (p) => `${p} rechazó el pedido. Probá con otro modelo.`,
  provider_error: (p) => `${p} está con problemas. Probá de nuevo en un rato.`,
  network: (p) => `No pudimos conectarnos con ${p}. Probá de nuevo.`,
  malformed_response: (p) => `${p} contestó algo que no se entiende. Probá de nuevo.`,
  canceled: () => 'Se canceló.',
}

/** `LLMError.message` puede traer el cuerpo del proveedor: no se usa ni en la respuesta ni en el log. */
export const desdeLLMError = (e: LLMError, proveedor: string) =>
  new ErrorDeFuncion(
    e.kind,
    httpDeLLMError(e).status,
    TEXTO_DE_LA_IA[e.kind](proveedor),
    `${e.provider} ${e.status ?? 'sin status'}`
  )
