/** Gemini por la Interactions API, sin estado en Google: el historial viaja entero cada vez. */
import type {
  LLMErrorKind,
  LLMFinishReason,
  LLMMessage,
  LLMProvider,
  LLMRequest,
  LLMResult,
  LLMToolCall,
} from './types.ts'
import { LLMError } from './types.ts'
import { esObjeto, pedirJson } from './peticion.ts'

const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/interactions'

/** El modelo ⊥ quiso contestar: es una respuesta, ⊥ un fallo. */
const BLOQUEOS = new Set([
  'safety',
  'recitation',
  'language',
  'prohibited_content',
  'spii',
  'blocklist',
  'image_safety',
  'image_prohibited_content',
  'image_recitation',
  'image_other',
  'content_blocked',
])

/** El modelo generó algo roto. */
const FALLOS_DE_GENERACION = new Set([
  'malformed_function_call',
  'malformed_tool_call',
  'unexpected_tool_call',
  'no_image',
  'too_many_tool_calls',
  'missing_thought_signature',
])

type Paso = Record<string, unknown>

/** Forma cruda de una `Interaction`. ⊥ cruza el borde de `LLMResult`. */
interface RespuestaCruda {
  status: string
  steps?: Paso[]
  errors?: Array<{ code?: string; message?: string }>
  model?: string
  usage?: {
    total_input_tokens?: number
    total_output_tokens?: number
    total_thought_tokens?: number
    total_tokens?: number
  }
}

/** `errors[].code` es una URI y el sobre viejo de Google usa mayúsculas: queda el nombre pelado. */
function codigo(valor: unknown): string {
  return typeof valor === 'string' ? (valor.split(/[/#]/).pop() ?? '').toLowerCase() : ''
}

/** El `code` y el `status` de un cuerpo de error: `{error}` o, con clave inválida, `[{error}]`. */
function codigosDeError(cuerpo: string): string[] {
  try {
    const json: unknown = JSON.parse(cuerpo)
    const sobre = Array.isArray(json) ? json[0] : json
    if (!esObjeto(sobre) || !esObjeto(sobre.error)) return []
    return [codigo(sobre.error.code), codigo(sobre.error.status)].filter(Boolean)
  } catch {
    return []
  }
}

function clasificar(codigos: string[], status?: number): LLMErrorKind {
  const es = (...nombres: string[]) => codigos.some((c) => nombres.includes(c))
  if (status === 401 || status === 403) return 'auth'
  if (es('authentication', 'unauthenticated', 'permission_denied')) return 'auth'
  if (status === 402 || es('payment_required', 'failed_precondition')) return 'no_credits'
  if (status === 404 || es('model_not_found', 'not_found')) return 'model_not_found'
  if (
    status === 429 ||
    es('rate_limit_exceeded', 'quota_exceeded', 'too_many_requests', 'resource_exhausted')
  ) {
    return 'rate_limit'
  }
  if (status !== undefined) return status >= 500 ? 'provider_error' : 'bad_request'
  // Fallo dentro de un 200: ⊥ hay status HTTP que mirar.
  if (codigos.some((c) => FALLOS_DE_GENERACION.has(c))) return 'malformed_response'
  if (es('invalid_request', 'invalid_argument', 'parameter_unknown', 'out_of_range')) {
    return 'bad_request'
  }
  return 'provider_error'
}

/** El historial del dominio → la lista de `steps` que espera la API. */
function aPasos(mensajes: LLMMessage[]): unknown[] {
  // `function_result` pide el nombre, y el mensaje `tool` solo trae el id.
  const nombres = new Map(
    mensajes.flatMap((m) => (m.toolCalls ?? []).map((tc) => [tc.id, tc.name] as const))
  )
  const texto = (t: string) => ({ type: 'text', text: t })

  return mensajes.flatMap((m): unknown[] => {
    switch (m.role) {
      case 'system':
        return []
      case 'user': {
        const content = [
          ...(m.imagenes ?? []).map((i) => ({
            type: 'image',
            mime_type: i.mimeType,
            data: i.data,
          })),
          ...(m.content.trim() ? [texto(m.content)] : []),
        ]
        return content.length ? [{ type: 'user_input', content }] : []
      }
      case 'tool':
        return [
          {
            type: 'function_result',
            call_id: m.toolCallId,
            name: nombres.get(m.toolCallId ?? ''),
            result: [texto(m.content)],
          },
        ]
      case 'assistant':
        // Los pasos propios vuelven intactos y en orden: los `thought` van firmados.
        if (m.estado?.proveedor === 'gemini') return m.estado.datos as unknown[]
        return [
          ...(m.content.trim() ? [{ type: 'model_output', content: [texto(m.content)] }] : []),
          ...(m.toolCalls ?? []).map((tc) => ({
            type: 'function_call',
            id: tc.id,
            name: tc.name,
            arguments: tc.arguments,
          })),
        ]
    }
  })
}

export class GeminiAdapter implements LLMProvider {
  readonly nombre = 'gemini'

  constructor(private readonly apiKey: string) {
    if (!apiKey) {
      throw new LLMError({
        kind: 'auth',
        provider: 'gemini',
        message: 'GeminiAdapter necesita una API key. Resolver la clave es del llamador.',
      })
    }
  }

  async complete(request: LLMRequest): Promise<LLMResult> {
    const system = request.messages
      .filter((m) => m.role === 'system' && m.content.trim())
      .map((m) => m.content)
      .join('\n\n')

    const respuesta = await pedirJson({
      proveedor: this.nombre,
      marca: 'Gemini',
      url: ENDPOINT,
      apiKey: this.apiKey,
      headers: { 'x-goog-api-key': this.apiKey },
      // ⊥ `temperature`: `generation_config` ⊥ la tiene en esta API.
      body: {
        model: request.model,
        input: aPasos(request.messages),
        ...(system ? { system_instruction: system } : {}),
        ...(request.tools?.length
          ? {
              tools: request.tools.map((t) => ({
                type: 'function',
                name: t.name,
                description: t.description,
                parameters: t.parameters,
              })),
            }
          : {}),
        ...(request.maxTokens !== undefined
          ? { generation_config: { max_output_tokens: request.maxTokens } }
          : {}),
        // Siempre: por defecto Google guarda la conversación.
        store: false,
      },
      signal: request.signal,
    })

    if (!respuesta.ok) {
      const codigos = codigosDeError(respuesta.cuerpo)
      if (codigos.some((c) => BLOQUEOS.has(c))) return this.bloqueada(request.model)
      throw new LLMError({
        // La clave inválida o vencida llega como 400 `INVALID_ARGUMENT`, igual que un pedido mal armado.
        kind: /API_KEY_INVALID|API key (not valid|expired)/i.test(respuesta.cuerpo)
          ? 'auth'
          : clasificar(codigos, respuesta.status),
        provider: this.nombre,
        status: respuesta.status,
        message: respuesta.mensaje,
      })
    }

    const cruda = respuesta.datos as RespuestaCruda
    if (!esObjeto(cruda) || typeof cruda.status !== 'string') {
      throw this.malformada('Gemini devolvió 200 sin `status`')
    }

    const codigos = (cruda.errors ?? []).map((e) => codigo(e?.code))
    if (codigos.some((c) => BLOQUEOS.has(c))) return this.bloqueada(cruda.model ?? request.model)

    const finishReason = this.razon(cruda, codigos)
    const pasos = cruda.steps ?? []
    // Cortada por tokens puede ⊥ traer ningún paso; las demás tienen que traerlos.
    if (!Array.isArray(pasos) || !pasos.every(esObjeto)) {
      throw this.malformada('Gemini devolvió 200 con `steps` mal formados')
    }
    if (!cruda.steps && (finishReason === 'stop' || finishReason === 'tool_calls')) {
      throw this.malformada('Gemini devolvió 200 sin `steps`')
    }

    const delModelo = pasos.filter((p) => p.type !== 'user_input' && p.type !== 'function_result')
    const pedidos = delModelo.filter((p) => p.type === 'function_call')
    const ejecutables = finishReason === 'tool_calls'
    const toolCalls: LLMToolCall[] = ejecutables
      ? pedidos.map((p) => ({
          id: String(p.id ?? ''),
          name: String(p.name ?? ''),
          arguments: esObjeto(p.arguments) ? p.arguments : {},
        }))
      : []

    const content = delModelo
      .filter((p) => p.type === 'model_output')
      .flatMap((p) => (Array.isArray(p.content) ? p.content : []))
      .map((c) => (esObjeto(c) && c.type === 'text' ? String(c.text ?? '') : ''))
      .join('')

    // Un pedido cortado, sin su resultado, haría fallar la vuelta siguiente.
    const conEstado = delModelo.length > 0 && (ejecutables || pedidos.length === 0)

    const u = cruda.usage
    const entrada = u?.total_input_tokens ?? 0
    // Lo pensado se cobra como salida.
    const salida = (u?.total_output_tokens ?? 0) + (u?.total_thought_tokens ?? 0)

    return {
      content,
      toolCalls,
      model: cruda.model ?? request.model,
      finishReason,
      ...(u
        ? {
            usage: {
              promptTokens: entrada,
              completionTokens: salida,
              totalTokens: u.total_tokens ?? entrada + salida,
            },
          }
        : {}),
      ...(conEstado ? { estado: { proveedor: this.nombre, datos: delModelo } } : {}),
    }
  }

  private razon(cruda: RespuestaCruda, codigos: string[]): LLMFinishReason {
    switch (cruda.status) {
      case 'completed':
        return 'stop'
      case 'requires_action':
        return 'tool_calls'
      case 'incomplete':
      case 'requires_continuation':
        return 'length'
      case 'failed':
      case 'cancelled': {
        const detalle = JSON.stringify(cruda.errors ?? []).slice(0, 500)
        throw new LLMError({
          kind: clasificar(codigos),
          provider: this.nombre,
          message: `Gemini terminó en ${cruda.status}: ${detalle.split(this.apiKey).join('***')}`,
        })
      }
      default:
        return 'unknown'
    }
  }

  private bloqueada(model: string): LLMResult {
    return { content: '', toolCalls: [], model, finishReason: 'content_filter' }
  }

  private malformada(message: string): LLMError {
    return new LLMError({ kind: 'malformed_response', provider: this.nombre, message })
  }
}
