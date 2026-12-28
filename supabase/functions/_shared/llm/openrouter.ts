import type {
  LLMFinishReason,
  LLMMessage,
  LLMProvider,
  LLMRequest,
  LLMResult,
  LLMToolCall,
} from './types.ts'
import { LLMError } from './types.ts'

const ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions'

interface ErrorCrudo {
  code?: unknown
  metadata?: Record<string, unknown> | null
}

/** Forma cruda de OpenRouter. Vive SOLO en este archivo — ⊥ cruza el borde de `LLMResult`. */
interface RespuestaCruda {
  error?: ErrorCrudo | null
  choices?: Array<{
    /** Falló a mitad de la respuesta: lo que haya en `message` está cortado. */
    error?: ErrorCrudo | null
    message?: {
      content?: string | null
      tool_calls?: Array<{
        id?: string
        function?: { name?: string; arguments?: string }
      }>
    }
    finish_reason?: string
  }>
  model?: string
  usage?: {
    prompt_tokens?: number
    completion_tokens?: number
    total_tokens?: number
  }
}

function aRazon(valor: string | undefined): LLMFinishReason {
  switch (valor) {
    case 'stop':
    case 'length':
    case 'tool_calls':
    case 'content_filter':
      return valor
    default:
      return 'unknown'
  }
}

/**
 * Los argumentos vienen como **string JSON**. Un modelo puede mandar algo que ⊥ parsea.
 * Devolver `{}` en vez de explotar es deliberado: una tool con argumentos vacíos falla con un
 * mensaje del dominio ("falta el parámetro X"), que es diagnosticable; un `SyntaxError` crudo
 * subiendo desde acá ⊥ dice qué herramienta ni qué mandó el modelo.
 */
function parsearArgumentos(crudo: string | undefined): Record<string, unknown> {
  if (!crudo) return {}
  try {
    const parsed = JSON.parse(crudo)
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {}
  } catch {
    // Sin el texto ni el nombre: los escribe el modelo con lo que leyó, y pueden traer datos del usuario.
    console.error('[openrouter] argumentos de una tool ⊥ parseables')
    return {}
  }
}

/**
 * El 403 por moderación trae qué se marcó o su `error_type`; el de la clave o el de un tope de gasto,
 * ⊥. Tomarlo por `auth` le diría al usuario que su clave está mal.
 */
const esModeracion = (status: number, metadata: Record<string, unknown>): boolean =>
  status === 403 &&
  (Array.isArray(metadata.reasons) ||
    typeof metadata.flagged_input === 'string' ||
    metadata.error_type === 'content_policy_violation' ||
    metadata.error_type === 'refusal')

/** `error.metadata` de un cuerpo de error. `{}` si ⊥ hay. */
function metadataDe(cuerpo: string): Record<string, unknown> {
  try {
    return (JSON.parse(cuerpo) as { error?: ErrorCrudo } | null)?.error?.metadata ?? {}
  } catch {
    return {}
  }
}

/** Mensaje del dominio → forma de OpenAI/OpenRouter. */
function aMensajeCrudo(m: LLMMessage): Record<string, unknown> {
  const base: Record<string, unknown> = { role: m.role, content: m.content }
  // Solo con imágenes `content` pasa a ser un array: sin ellas el body ⊥ cambia.
  if (m.imagenes?.length) {
    base.content = [
      ...(m.content ? [{ type: 'text', text: m.content }] : []),
      ...m.imagenes.map((i) => ({
        type: 'image_url',
        image_url: { url: `data:${i.mimeType};base64,${i.data}` },
      })),
    ]
  }
  if (m.toolCallId) base.tool_call_id = m.toolCallId
  if (m.toolCalls?.length) {
    base.tool_calls = m.toolCalls.map((tc) => ({
      id: tc.id,
      type: 'function',
      function: { name: tc.name, arguments: JSON.stringify(tc.arguments) },
    }))
  }
  return base
}

export class OpenRouterAdapter implements LLMProvider {
  readonly nombre = 'openrouter'

  constructor(private readonly apiKey: string) {
    if (!apiKey) {
      throw new LLMError({
        kind: 'auth',
        provider: 'openrouter',
        message: 'OpenRouterAdapter necesita una API key. Resolver la clave es del llamador.',
      })
    }
  }

  async complete(request: LLMRequest): Promise<LLMResult> {
    let respuesta: Response
    try {
      respuesta = await fetch(ENDPOINT, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: request.model,
          messages: request.messages.map(aMensajeCrudo),
          ...(request.tools?.length
            ? {
                tools: request.tools.map((t) => ({
                  type: 'function',
                  function: {
                    name: t.name,
                    description: t.description,
                    parameters: t.parameters,
                  },
                })),
              }
            : {}),
          ...(request.temperature !== undefined ? { temperature: request.temperature } : {}),
          ...(request.maxTokens !== undefined ? { max_tokens: request.maxTokens } : {}),
          ...(request.sinRecopilacion ? { provider: { data_collection: 'deny' } } : {}),
          stream: false,
        }),
        signal: request.signal,
      })
    } catch (e) {
      if (request.signal?.aborted) {
        throw new LLMError({
          kind: 'canceled',
          provider: this.nombre,
          message: 'La consulta a OpenRouter la canceló el llamador',
        })
      }
      throw new LLMError({
        kind: 'network',
        provider: this.nombre,
        message:
          e instanceof Error ? this.tachar(e.message) : 'Fallo de red hablando con OpenRouter',
      })
    }

    if (!respuesta.ok) {
      return this.fallar(respuesta.status, await this.cuerpo(respuesta), request)
    }

    let cruda: RespuestaCruda
    try {
      cruda = (await respuesta.json()) as RespuestaCruda
    } catch {
      throw new LLMError({
        kind: 'malformed_response',
        provider: this.nombre,
        message: 'OpenRouter devolvió 200 con un cuerpo que ⊥ es JSON',
      })
    }

    const choice = cruda.choices?.[0]
    // El 200 sale cuando el proveedor de atrás acepta el pedido. Si después falla, el motivo viene acá,
    // con el status en `code`. Lo que haya llegado a escribir está cortado: se descarta.
    const error = cruda.error ?? choice?.error
    if (error) {
      const status = typeof error.code === 'number' ? error.code : 502
      return this.fallar(status, this.tachar(JSON.stringify({ error })), request)
    }
    if (!choice) {
      // 200 sin choices pasa cuando el modelo esta caido del lado del gateway. Es su propio caso:
      // devolver `content: ""` haria que el llamador crea que el modelo no tuvo nada que decir.
      throw new LLMError({
        kind: 'malformed_response',
        provider: this.nombre,
        message: 'OpenRouter devolvió 200 sin ninguna opción en `choices`',
      })
    }

    const toolCalls: LLMToolCall[] = (choice.message?.tool_calls ?? []).map((tc, i) => ({
      id: tc.id ?? `tool_${i}`,
      name: tc.function?.name ?? '',
      arguments: parsearArgumentos(tc.function?.arguments),
    }))

    return {
      content: choice.message?.content ?? '',
      toolCalls,
      model: cruda.model ?? request.model,
      finishReason: aRazon(choice.finish_reason),
      ...(cruda.usage
        ? {
            usage: {
              promptTokens: cruda.usage.prompt_tokens ?? 0,
              completionTokens: cruda.usage.completion_tokens ?? 0,
              totalTokens: cruda.usage.total_tokens ?? 0,
            },
          }
        : {}),
    }
  }

  /** Lo que el filtro frenó es un resultado; el resto se lanza. `cuerpo` ya viene sin la clave. */
  private fallar(status: number, cuerpo: string, request: LLMRequest): LLMResult {
    const metadata = metadataDe(cuerpo)
    if (esModeracion(status, metadata)) {
      return { content: '', toolCalls: [], model: request.model, finishReason: 'content_filter' }
    }
    // Para el LOG. ⊥ se le muestra al usuario: el cuerpo puede traer el prompt.
    const message = `OpenRouter respondió ${status}${cuerpo ? `: ${cuerpo.slice(0, 500)}` : ''}`
    throw new LLMError({
      kind: this.clasificar(status, message, metadata, request.sinRecopilacion),
      provider: this.nombre,
      status,
      message,
    })
  }

  private clasificar(
    status: number,
    detalle: string,
    metadata: Record<string, unknown>,
    sinRecopilacion = false
  ) {
    if (status === 401 || status === 403) return 'auth' as const
    // Hay saldo, pero lo reservan pedidos en curso o recién terminados: se libera solo.
    if (status === 402 && metadata.limit_source === 'openrouter_in_flight_budget') {
      return 'rate_limit' as const
    }
    if (status === 402) return 'no_credits' as const
    // El id está bien: ningún proveedor de ese modelo acepta herramientas (o imágenes).
    if (status === 404 && /No endpoints found that support/i.test(detalle)) {
      return 'unsupported' as const
    }
    // «No endpoints … matching your (guardrail restrictions and) data policy»: el modelo existe.
    if (status === 404 && sinRecopilacion && /data policy/i.test(detalle)) {
      return 'no_private_provider' as const
    }
    // Un id inexistente llega como 400; uno sin proveedor que lo sirva, como 404.
    if (status === 404 || (status === 400 && /is not a valid model ID/i.test(detalle))) {
      return 'model_not_found' as const
    }
    if (status === 429) return 'rate_limit' as const
    if (status >= 500) return 'provider_error' as const
    return 'bad_request' as const
  }

  /** Un header inválido hace que Deno repita la clave en el mensaje, y ese mensaje va al log. */
  private tachar(texto: string): string {
    return texto.split(this.apiKey).join('***')
  }

  /** El cuerpo de un error. Es opcional: el status ya alcanza para clasificar. */
  private async cuerpo(respuesta: Response): Promise<string> {
    try {
      return this.tachar(await respuesta.text())
    } catch {
      return ''
    }
  }
}
