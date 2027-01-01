/**
 * Grok directo con xAI, por la Responses API y sin estado: el historial viaja entero cada vez.
 *
 * Contrastado el 2026-12-28 con la documentación y el OpenAPI de xAI (https://docs.x.ai/llms-full.txt,
 * https://docs.x.ai/openapi.json). Chat Completions está deprecada y ⊥ puede devolver el razonamiento
 * cifrado. ⊥ probado contra la API real; lo que la documentación ⊥ dice está marcado «sin confirmar».
 */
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

/** El host que usa hoy la documentación. `api.x.ai` sigue nombrado como equivalente. */
const ENDPOINT = 'https://api.grok.com/v1/responses'

type Item = Record<string, unknown>

/** Forma cruda de una `ModelResponse`. ⊥ cruza el borde de `LLMResult`. */
interface RespuestaCruda {
  status?: string
  output: Item[]
  incomplete_details?: { reason?: string } | null
  error?: unknown
  model?: string
  usage?: {
    input_tokens?: number
    output_tokens?: number
    total_tokens?: number
  } | null
}

/** Un mensaje del dominio → sus ítems de `input`. Los que quedan vacíos ⊥ se mandan. */
function aItems(m: LLMMessage): unknown[] {
  switch (m.role) {
    case 'system':
      // La API acepta `system` en cualquier posición: queda donde lo puso el llamador.
      return m.content.trim() ? [{ role: 'system', content: m.content }] : []
    case 'user': {
      const content = [
        ...(m.imagenes ?? []).map((i) => ({
          type: 'input_image',
          image_url: `data:${i.mimeType};base64,${i.data}`,
        })),
        ...(m.content.trim() ? [{ type: 'input_text', text: m.content }] : []),
      ]
      return content.length ? [{ role: 'user', content }] : []
    }
    case 'tool':
      return [{ type: 'function_call_output', call_id: m.toolCallId, output: m.content }]
    case 'assistant':
      // Los ítems propios vuelven intactos y en orden. Sin el razonamiento la API contesta 200 igual
      // y responde peor; con el cifrado tocado, 400.
      if (m.estado?.proveedor === 'grok') return m.estado.datos as unknown[]
      return [
        ...(m.content.trim() ? [{ role: 'assistant', content: m.content }] : []),
        ...(m.toolCalls ?? []).map((tc) => ({
          type: 'function_call',
          call_id: tc.id,
          name: tc.name,
          arguments: JSON.stringify(tc.arguments),
        })),
      ]
  }
}

/** Vienen como string JSON. Uno roto → `{}`: la herramienta falla con un mensaje del dominio. */
function parsearArgumentos(crudo: unknown): Record<string, unknown> {
  if (typeof crudo !== 'string' || !crudo) return {}
  try {
    const parsed: unknown = JSON.parse(crudo)
    return esObjeto(parsed) ? parsed : {}
  } catch {
    // Sin el texto ni el nombre: los escribe el modelo con lo que leyó, y pueden traer datos del usuario.
    console.error('[grok] argumentos de una tool ⊥ parseables')
    return {}
  }
}

/**
 * El pedido viola las reglas de uso y se frenó antes de generar: xAI lo cobra aparte (0,05 USD).
 * Sin confirmar: ni el status ni el texto están documentados.
 */
const MODERACION = /violat\w*[^.]{0,40}usage (guideline|polic)|SAFETY_CHECK/i

/**
 * Sin saldo o con el tope de gasto alcanzado, xAI rechaza los pedidos.
 * Sin confirmar: la documentación ⊥ dice con qué status ni qué texto ∴ se mira el texto en cualquiera.
 */
const SIN_CREDITO = /used all[^.]{0,30}credits|(any|no|more|out of) credits|spending limit/i

/** El 400 por clave inválida está documentado; su texto ⊥ (sin confirmar). */
const CLAVE_INVALIDA =
  /(incorrect|invalid|expired)[^.]{0,20}api key|api key[^.]{0,30}(incorrect|invalid|not valid|expired)/i

/** Los modelos multi-agent ⊥ aceptan funciones propias. El texto del rechazo está sin confirmar. */
const NO_ACEPTA =
  /(tool|function|image)[^.]{0,60}not (currently )?supported|does not support[^.]{0,60}(tool|function|image)/i

function clasificar(status: number, cuerpo: string): LLMErrorKind {
  // Antes que el status: el mismo aviso puede llegar como 403 o 429, y ⊥ es la clave ni el ritmo.
  if (status === 402 || (status < 500 && SIN_CREDITO.test(cuerpo))) return 'no_credits'
  if (status === 401 || status === 403) return 'auth'
  if (status === 404) return 'model_not_found'
  // Ritmo propio, subida brusca (`slow_down`) o modelo sin capacidad: en los tres se espera.
  if (status === 429) return 'rate_limit'
  if (status >= 500) return 'provider_error'
  if (status === 400 && CLAVE_INVALIDA.test(cuerpo)) return 'auth'
  if (status === 400 && NO_ACEPTA.test(cuerpo)) return 'unsupported'
  return 'bad_request'
}

export class GrokAdapter implements LLMProvider {
  readonly nombre = 'grok'

  constructor(private readonly apiKey: string) {
    if (!apiKey) {
      throw new LLMError({
        kind: 'auth',
        provider: 'grok',
        message: 'GrokAdapter necesita una API key. Resolver la clave es del llamador.',
      })
    }
  }

  async complete(request: LLMRequest): Promise<LLMResult> {
    const respuesta = await pedirJson({
      proveedor: this.nombre,
      marca: 'Grok',
      url: ENDPOINT,
      apiKey: this.apiKey,
      headers: { Authorization: `Bearer ${this.apiKey}` },
      body: {
        model: request.model,
        input: request.messages.flatMap(aItems),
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
        ...(request.temperature !== undefined ? { temperature: request.temperature } : {}),
        // Limita solo el texto visible: lo que razona ⊥ cuenta para este tope.
        ...(request.maxTokens !== undefined ? { max_output_tokens: request.maxTokens } : {}),
        // Siempre los dos. Por defecto xAI guarda la respuesta 30 días. El razonamiento cifrado llega
        // igual sin pedirlo, pero sin este `include` xAI además guarda la traza de su lado.
        // ⚠️ La copia de auditoría de 30 días ⊥ se apaga desde acá: eso es Zero Data Retention, que
        // activa el equipo dueño de la clave en la consola.
        store: false,
        include: ['reasoning.encrypted_content'],
      },
      signal: request.signal,
    })

    if (!respuesta.ok) {
      const { status, cuerpo } = respuesta
      if ((status === 400 || status === 403) && MODERACION.test(cuerpo)) {
        return this.bloqueada(request.model)
      }
      throw new LLMError({
        kind: clasificar(status, cuerpo),
        provider: this.nombre,
        status,
        message: respuesta.mensaje,
      })
    }

    const cruda = respuesta.datos as RespuestaCruda
    if (esObjeto(cruda) && cruda.error) {
      // La forma de `error` ⊥ está documentada: va entera al log.
      const detalle = JSON.stringify(cruda.error).split(this.apiKey).join('***').slice(0, 500)
      throw new LLMError({
        kind: 'provider_error',
        provider: this.nombre,
        message: `Grok devolvió 200 con un error: ${detalle}`,
      })
    }
    if (!esObjeto(cruda) || !Array.isArray(cruda.output) || !cruda.output.every(esObjeto)) {
      throw new LLMError({
        kind: 'malformed_response',
        provider: this.nombre,
        message: 'Grok devolvió 200 sin un `output` de ítems',
      })
    }

    const partes = cruda.output
      .filter((i) => i.type === 'message')
      .flatMap((i) => (Array.isArray(i.content) ? i.content : []))
      .filter(esObjeto)
    const pedidos = cruda.output.filter((i) => i.type === 'function_call')
    const finishReason = this.razon(cruda, partes, pedidos.length > 0)

    const u = cruda.usage
    const entrada = u?.input_tokens ?? 0
    // Lo razonado se cobra como salida, y los ejemplos de xAI a veces lo suman solo en el total.
    const salida = Math.max(u?.output_tokens ?? 0, (u?.total_tokens ?? 0) - entrada)
    const comun = {
      model: cruda.model ?? request.model,
      ...(u
        ? {
            usage: {
              promptTokens: entrada,
              completionTokens: salida,
              totalTokens: entrada + salida,
            },
          }
        : {}),
    }

    // Puede frenarse a mitad de la respuesta: lo escrito hasta ahí se descarta.
    if (finishReason === 'content_filter') return { ...this.bloqueada(request.model), ...comun }

    const ejecutables = finishReason === 'tool_calls'
    const toolCalls: LLMToolCall[] = ejecutables
      ? pedidos.map((p) => ({
          // `call_id` y ⊥ `id`: con el otro, la API acepta el resultado y el modelo ⊥ lo relaciona.
          id: String(p.call_id ?? ''),
          name: String(p.name ?? ''),
          arguments: parsearArgumentos(p.arguments),
        }))
      : []

    // Un pedido cortado quedaría sin su resultado en la vuelta siguiente.
    const conEstado = cruda.output.length > 0 && (ejecutables || pedidos.length === 0)

    return {
      content: partes.map((p) => (p.type === 'output_text' ? String(p.text ?? '') : '')).join(''),
      toolCalls,
      finishReason,
      ...comun,
      ...(conEstado ? { estado: { proveedor: this.nombre, datos: cruda.output } } : {}),
    }
  }

  private razon(cruda: RespuestaCruda, partes: Item[], conPedidos: boolean): LLMFinishReason {
    if (partes.some((p) => p.type === 'refusal')) return 'content_filter'
    if (cruda.status === 'completed') return conPedidos ? 'tool_calls' : 'stop'
    if (cruda.status !== 'incomplete') return 'unknown'
    // Las otras son topes: `max_output_tokens`, `max_prompt_tokens` y `max_time_limit`.
    return cruda.incomplete_details?.reason === 'content_filter' ? 'content_filter' : 'length'
  }

  private bloqueada(model: string): LLMResult {
    return { content: '', toolCalls: [], model, finishReason: 'content_filter' }
  }
}
