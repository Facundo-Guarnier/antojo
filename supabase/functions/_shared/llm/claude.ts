import type {
  LLMFinishReason,
  LLMMessage,
  LLMProvider,
  LLMRequest,
  LLMResult,
  LLMToolCall,
} from './types.ts'
import { LLMError } from './types.ts'
import { esObjeto, pedirJson } from './peticion.ts'

const ENDPOINT = 'https://api.anthropic.com/v1/messages'
const VERSION = '2026-10-21'
/** La API lo exige. 16000 alcanza sin streaming y ⊥ corta respuestas largas. */
const MAX_TOKENS = 16000

type Bloque = Record<string, unknown>

interface MensajeCrudo {
  role: 'user' | 'assistant'
  content: unknown[]
}

/** Forma cruda de la Messages API. ⊥ cruza el borde de `LLMResult`. */
interface RespuestaCruda {
  content: Bloque[]
  model?: string
  stop_reason?: string
  usage?: {
    input_tokens?: number
    output_tokens?: number
    cache_creation_input_tokens?: number | null
    cache_read_input_tokens?: number | null
  }
}

function aRazon(valor: string | undefined): LLMFinishReason {
  switch (valor) {
    case 'end_turn':
    case 'stop_sequence':
      return 'stop'
    case 'max_tokens':
      return 'length'
    case 'tool_use':
      return 'tool_calls'
    case 'refusal':
      return 'content_filter'
    default:
      return 'unknown'
  }
}

/** Un mensaje que ⊥ es `system` ni `tool` → bloques. Sin bloques, ⊥ se manda. */
function aBloques(m: LLMMessage): unknown[] {
  // Los bloques propios vuelven intactos: la API rechaza un `thinking` tocado o reordenado.
  if (m.role === 'assistant' && m.estado?.proveedor === 'claude') {
    return m.estado.datos as unknown[]
  }
  return [
    ...(m.imagenes ?? []).map((i) => ({
      type: 'image',
      source: { type: 'base64', media_type: i.mimeType, data: i.data },
    })),
    // La API rechaza un bloque de texto vacío.
    ...(m.content.trim() ? [{ type: 'text', text: m.content }] : []),
    ...(m.toolCalls ?? []).map((tc) => ({
      type: 'tool_use',
      id: tc.id,
      name: tc.name,
      input: tc.arguments,
    })),
  ]
}

function aMensajes(mensajes: LLMMessage[]): MensajeCrudo[] {
  const crudos: MensajeCrudo[] = []
  // Todos los resultados de una vuelta van en UN mensaje: este es el que se está llenando.
  let resultados: unknown[] | null = null

  for (const m of mensajes) {
    if (m.role === 'system') continue
    if (m.role === 'tool') {
      if (!resultados) {
        resultados = []
        crudos.push({ role: 'user', content: resultados })
      }
      resultados.push({ type: 'tool_result', tool_use_id: m.toolCallId, content: m.content })
      continue
    }
    resultados = null
    const content = aBloques(m)
    if (content.length) crudos.push({ role: m.role, content })
  }

  // La API exige que la conversación empiece y termine con `user`.
  const relleno = (): MensajeCrudo => ({
    role: 'user',
    content: [{ type: 'text', text: '(continuación)' }],
  })
  if (crudos[0]?.role === 'assistant') crudos.unshift(relleno())
  if (crudos.at(-1)?.role === 'assistant') crudos.push(relleno())
  return crudos
}

export class ClaudeAdapter implements LLMProvider {
  readonly nombre = 'claude'

  constructor(private readonly apiKey: string) {
    if (!apiKey) {
      throw new LLMError({
        kind: 'auth',
        provider: 'claude',
        message: 'ClaudeAdapter necesita una API key. Resolver la clave es del llamador.',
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
      marca: 'Claude',
      url: ENDPOINT,
      apiKey: this.apiKey,
      headers: { 'x-api-key': this.apiKey, 'anthropic-version': VERSION },
      // ⊥ `temperature`: con esta versión de la API es un 400.
      body: {
        model: request.model,
        max_tokens: request.maxTokens ?? MAX_TOKENS,
        ...(system ? { system } : {}),
        messages: aMensajes(request.messages),
        ...(request.tools?.length
          ? {
              tools: request.tools.map((t) => ({
                name: t.name,
                description: t.description,
                input_schema: t.parameters,
              })),
            }
          : {}),
      },
      signal: request.signal,
    })

    if (!respuesta.ok) {
      // El filtro de contenido a veces llega como un 400 en vez de `refusal`.
      if (respuesta.status === 400 && /content filtering policy/i.test(respuesta.cuerpo)) {
        return { content: '', toolCalls: [], model: request.model, finishReason: 'content_filter' }
      }
      throw new LLMError({
        kind: this.clasificar(respuesta.status, respuesta.cuerpo),
        provider: this.nombre,
        status: respuesta.status,
        message: respuesta.mensaje,
      })
    }

    const cruda = respuesta.datos as RespuestaCruda
    if (!esObjeto(cruda) || !Array.isArray(cruda.content) || !cruda.content.every(esObjeto)) {
      throw new LLMError({
        kind: 'malformed_response',
        provider: this.nombre,
        message: 'Claude devolvió 200 sin un `content` de bloques',
      })
    }

    const usos = cruda.content.filter((b) => b.type === 'tool_use')
    // Fuera de `tool_use` los pedidos pueden estar cortados: ⊥ se ejecutan.
    const ejecutables = cruda.stop_reason === 'tool_use'
    const toolCalls: LLMToolCall[] = ejecutables
      ? usos.map((b) => ({
          id: String(b.id ?? ''),
          name: String(b.name ?? ''),
          arguments: esObjeto(b.input) ? b.input : {},
        }))
      : []

    // Puede negarse a mitad de la respuesta: lo escrito hasta ahí se descarta.
    const rechazada = cruda.stop_reason === 'refusal'
    // Un estado con un `tool_use` que nadie va a responder sería un 400 en la vuelta siguiente.
    const conEstado = !rechazada && (ejecutables || usos.length === 0)

    const u = cruda.usage
    const entrada =
      (u?.input_tokens ?? 0) +
      (u?.cache_creation_input_tokens ?? 0) +
      (u?.cache_read_input_tokens ?? 0)
    const salida = u?.output_tokens ?? 0

    return {
      content: rechazada
        ? ''
        : cruda.content.map((b) => (b.type === 'text' ? String(b.text ?? '') : '')).join(''),
      toolCalls,
      model: cruda.model ?? request.model,
      finishReason: aRazon(cruda.stop_reason),
      ...(u
        ? {
            usage: {
              promptTokens: entrada,
              completionTokens: salida,
              totalTokens: entrada + salida,
            },
          }
        : {}),
      ...(conEstado ? { estado: { proveedor: this.nombre, datos: cruda.content } } : {}),
    }
  }

  private clasificar(status: number, cuerpo: string) {
    if (status === 401 || status === 403) return 'auth' as const
    // El saldo agotado y el límite que puso el usuario llegan como 400; el tope del nivel, como 429.
    if (
      status === 402 ||
      (status === 400 && /credit balance is too low|reached your specified/i.test(cuerpo)) ||
      (status === 429 && cuerpo.includes('enforced_spend_limit_reached'))
    ) {
      return 'no_credits' as const
    }
    if (status === 404) return 'model_not_found' as const
    if (status === 429) return 'rate_limit' as const
    if (status >= 500) return 'provider_error' as const
    return 'bad_request' as const
  }
}
