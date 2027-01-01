/**
 * Tests for the adapter in this same folder.
 *
 * ## Where this file goes
 *
 * The adapter is copied to `supabase/functions/_shared/llm/`, but the test is NOT copied next to
 * it: it goes to `tests/unit/llm/`, with the rest of the unit tests. That's why the imports below
 * are `../../../supabase/...` — they assume exactly that pair of destinations.
 *
 * Put the adapter somewhere else and the only thing to fix is those 3 import lines.
 *
 * ⚠️ The adapter ! be importable from **Node**, ⊥ only from Deno. That is the whole reason this
 * file can exist: a `import … from "https://esm.sh/…"` inside the adapter makes it Deno-only ∴
 * unreachable from vitest, and the layer goes untested. 🔗 `README.md` in this folder.
 *
 * ## What these tests are actually defending
 *
 * ⊥ that the adapter "works" — that **nothing provider-shaped escapes it**. Every assertion here
 * is about the boundary: no `choices`, arguments always parsed, `toolCalls` always an array,
 * HTTP codes collapsed into kinds, and the provider's error body never reaching the user.
 * Those are the invariants that break silently when someone adds a second provider.
 */

import { describe, it, expect, vi, afterEach } from 'vitest'
import { OpenRouterAdapter } from '../../../supabase/functions/_shared/llm/openrouter.ts'
import { LLMError } from '../../../supabase/functions/_shared/llm/types.ts'
import { httpDeLLMError } from '../../../supabase/functions/_shared/llm/http.ts'

function responderCon(cuerpo: unknown, init: { status?: number } = {}) {
  const status = init.status ?? 200
  const fetchMock = vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => cuerpo,
    text: async () => (typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo)),
  } as unknown as Response)
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const PEDIDO = { model: 'un/modelo', messages: [{ role: 'user' as const, content: 'hola' }] }

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('OpenRouterAdapter — normalización', () => {
  it('convierte la respuesta cruda en LLMResult y ⊥ deja escapar la forma del proveedor', async () => {
    responderCon({
      choices: [{ message: { content: 'respuesta' }, finish_reason: 'stop' }],
      model: 'el/que-respondio',
      usage: { prompt_tokens: 10, completion_tokens: 4, total_tokens: 14 },
    })

    const resultado = await new OpenRouterAdapter('k').complete(PEDIDO)

    expect(resultado).toEqual({
      content: 'respuesta',
      toolCalls: [],
      model: 'el/que-respondio',
      finishReason: 'stop',
      usage: { promptTokens: 10, completionTokens: 4, totalTokens: 14 },
    })
    // Lo importante: ⊥ hay `choices` en lo que sale.
    expect(resultado).not.toHaveProperty('choices')
  })

  it('devuelve el modelo que RESPONDIÓ, que puede ⊥ ser el pedido', async () => {
    responderCon({
      choices: [{ message: { content: 'x' }, finish_reason: 'stop' }],
      model: 'fallback/otro-modelo',
    })
    const { model } = await new OpenRouterAdapter('k').complete(PEDIDO)
    expect(model).toBe('fallback/otro-modelo')
  })

  it('toolCalls es SIEMPRE un array, aunque el proveedor ⊥ mande el campo', async () => {
    responderCon({ choices: [{ message: { content: 'x' }, finish_reason: 'stop' }] })
    const { toolCalls } = await new OpenRouterAdapter('k').complete(PEDIDO)
    expect(toolCalls).toEqual([])
  })

  it('parsea los argumentos de las tools, que el proveedor manda como string JSON', async () => {
    responderCon({
      choices: [
        {
          message: {
            content: '',
            tool_calls: [
              {
                id: 'call_1',
                function: { name: 'buscar_tarea', arguments: '{"query":"pendientes","limite":5}' },
              },
            ],
          },
          finish_reason: 'tool_calls',
        },
      ],
    })

    const { toolCalls, finishReason } = await new OpenRouterAdapter('k').complete(PEDIDO)

    expect(finishReason).toBe('tool_calls')
    expect(toolCalls).toEqual([
      { id: 'call_1', name: 'buscar_tarea', arguments: { query: 'pendientes', limite: 5 } },
    ])
    // El punto de la capa: el llamador ⊥ hace JSON.parse.
    expect(typeof toolCalls[0].arguments).toBe('object')
  })

  it('argumentos ⊥ parseables → {} en vez de reventar', async () => {
    responderCon({
      choices: [
        {
          message: {
            content: '',
            tool_calls: [{ id: 'c', function: { name: 'rota', arguments: '{esto no es json' } }],
          },
          finish_reason: 'tool_calls',
        },
      ],
    })

    const { toolCalls } = await new OpenRouterAdapter('k').complete(PEDIDO)
    expect(toolCalls[0].arguments).toEqual({})
  })

  it('al log ⊥ va el nombre de la tool: lo escribe el modelo, con lo que leyó', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    responderCon({
      choices: [
        { message: { tool_calls: [{ function: { name: 'texto privado', arguments: '{roto' } }] } },
      ],
    })
    await new OpenRouterAdapter('k').complete(PEDIDO)
    expect(log).toHaveBeenCalledOnce()
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/texto privado|roto/)
    log.mockRestore()
  })

  it('manda las tools en la forma que espera el proveedor, ⊥ en la nuestra', async () => {
    const fetchMock = responderCon({
      choices: [{ message: { content: 'x' }, finish_reason: 'stop' }],
    })

    await new OpenRouterAdapter('k').complete({
      ...PEDIDO,
      tools: [{ name: 'buscar', description: 'busca', parameters: { type: 'object' } }],
    })

    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body.tools).toEqual([
      {
        type: 'function',
        function: { name: 'buscar', description: 'busca', parameters: { type: 'object' } },
      },
    ])
  })

  it('serializa de vuelta un mensaje de assistant con toolCalls (ida y vuelta)', async () => {
    const fetchMock = responderCon({
      choices: [{ message: { content: 'x' }, finish_reason: 'stop' }],
    })

    await new OpenRouterAdapter('k').complete({
      model: 'm',
      messages: [
        {
          role: 'assistant',
          content: '',
          toolCalls: [{ id: 'c1', name: 'buscar', arguments: { q: 'a' } }],
        },
        { role: 'tool', content: '{"ok":true}', toolCallId: 'c1' },
      ],
    })

    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body.messages[0].tool_calls).toEqual([
      { id: 'c1', type: 'function', function: { name: 'buscar', arguments: '{"q":"a"}' } },
    ])
    expect(body.messages[1].tool_call_id).toBe('c1')
  })

  it('⊥ manda `tools` ni `temperature` si ⊥ se pidieron', async () => {
    const fetchMock = responderCon({
      choices: [{ message: { content: 'x' }, finish_reason: 'stop' }],
    })
    await new OpenRouterAdapter('k').complete(PEDIDO)
    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body).not.toHaveProperty('tools')
    expect(body).not.toHaveProperty('temperature')
    expect(body.stream).toBe(false)
  })
})

describe('OpenRouterAdapter — imágenes y estado', () => {
  const OK = { choices: [{ message: { content: 'x' }, finish_reason: 'stop' }] }
  const PNG = { mimeType: 'image/png', data: 'QUJD' }

  it('un mensaje con imágenes viaja como array, con data URL', async () => {
    const fetchMock = responderCon(OK)
    await new OpenRouterAdapter('k').complete({
      model: 'un/modelo',
      messages: [
        { role: 'user', content: '¿qué es?', imagenes: [PNG] },
        { role: 'user', content: '', imagenes: [PNG] },
      ],
    })

    const imagen = { type: 'image_url', image_url: { url: 'data:image/png;base64,QUJD' } }
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).messages).toEqual([
      { role: 'user', content: [{ type: 'text', text: '¿qué es?' }, imagen] },
      { role: 'user', content: [imagen] },
    ])
  })

  it('sin imágenes el body es el de siempre, y el estado ajeno se ignora', async () => {
    const fetchMock = responderCon(OK)
    await new OpenRouterAdapter('k').complete({
      model: 'un/modelo',
      messages: [
        { role: 'user', content: 'hola', imagenes: [] },
        { role: 'assistant', content: 'ey', estado: { proveedor: 'claude', datos: [{}] } },
      ],
    })

    expect(fetchMock.mock.calls[0][1].body).toBe(
      '{"model":"un/modelo","messages":[{"role":"user","content":"hola"},{"role":"assistant","content":"ey"}],"stream":false}'
    )
  })
})

describe('OpenRouterAdapter — sinRecopilacion', () => {
  const SIN_PROVEEDORES = {
    error: {
      message: 'No endpoints available matching your guardrail restrictions and data policy.',
      code: 404,
    },
  }
  const fallar = (sinRecopilacion: boolean) =>
    new OpenRouterAdapter('k').complete({ ...PEDIDO, sinRecopilacion }).catch((e) => e)

  it('pide proveedores que no recopilen, y sin pedirlo el body ⊥ cambia', async () => {
    const fetchMock = responderCon({ choices: [{ message: { content: 'x' } }] })
    await new OpenRouterAdapter('k').complete({ ...PEDIDO, sinRecopilacion: true })
    await new OpenRouterAdapter('k').complete(PEDIDO)
    const [con, sin] = fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body))
    expect(con.provider).toEqual({ data_collection: 'deny' })
    expect(sin).not.toHaveProperty('provider')
  })

  it('si ninguno cumple → no_private_provider, ⊥ «modelo inexistente»', async () => {
    responderCon(SIN_PROVEEDORES, { status: 404 })
    const error = await fallar(true)
    expect(error).toMatchObject({ kind: 'no_private_provider', retryable: false })
    expect(httpDeLLMError(error).error).toContain('no guarda los datos')
  })

  it.each([
    [
      'un modelo que ⊥ existe',
      { error: { message: 'No endpoints found for x/y' } },
      true,
      'model_not_found',
    ],
    [
      'uno sin herramientas',
      { error: { message: 'No endpoints found that support tool use' } },
      true,
      'unsupported',
    ],
    ['un pedido que ⊥ lo exige', SIN_PROVEEDORES, false, 'model_not_found'],
  ])('%s sigue como antes', async (_caso, cuerpo, sinRecopilacion, kind) => {
    responderCon(cuerpo, { status: 404 })
    expect((await fallar(sinRecopilacion)).kind).toBe(kind)
  })
})

describe('OpenRouterAdapter — errores normalizados', () => {
  it.each([
    [429, 'rate_limit', true],
    [402, 'no_credits', false],
    [401, 'auth', false],
    [403, 'auth', false],
    [400, 'bad_request', false],
    [404, 'model_not_found', false],
    [500, 'provider_error', true],
    [503, 'provider_error', true],
  ])('HTTP %i → kind %s (retryable: %s)', async (status, kind, retryable) => {
    responderCon('boom', { status })
    const error = await new OpenRouterAdapter('k').complete(PEDIDO).catch((e) => e)

    expect(error).toBeInstanceOf(LLMError)
    expect(error.kind).toBe(kind)
    expect(error.status).toBe(status)
    expect(error.retryable).toBe(retryable)
  })

  // La clave está bien; lo que se bloqueó es el pedido
  it.each([
    ['reasons', { reasons: ['sexual'], provider_name: 'x' }],
    ['flagged_input', { flagged_input: 'algo…' }],
  ])('403 por moderación (%s) → content_filter vacío, sin lanzar', async (_campo, metadata) => {
    responderCon(
      { error: { code: 403, message: 'Your input was flagged', metadata } },
      { status: 403 }
    )
    expect(await new OpenRouterAdapter('k').complete(PEDIDO)).toEqual({
      content: '',
      toolCalls: [],
      model: 'un/modelo',
      finishReason: 'content_filter',
    })
  })

  // El 200 sale cuando el proveedor de atrás acepta: lo que falle después viene en el cuerpo
  describe('200 con un error adentro', () => {
    const conError = (code: unknown, error_type: string) => ({
      error: { code, message: 'x', metadata: { error_type } },
    })

    it.each([
      [429, 'rate_limit_exceeded', 'rate_limit'],
      [402, 'payment_required', 'no_credits'],
      [401, 'authentication', 'auth'],
      [400, 'context_length_exceeded', 'bad_request'],
      [502, 'provider_unavailable', 'provider_error'],
      [undefined, 'unmapped', 'provider_error'],
    ])('%s %s → %s, venga suelto o en la opción', async (code, tipo, kind) => {
      const cuerpo = conError(code, tipo)
      const cortada = {
        choices: [{ message: { content: 'a med' }, finish_reason: 'error', ...cuerpo }],
      }
      for (const respuesta of [cuerpo, { ...cuerpo, choices: [] }, cortada]) {
        responderCon(respuesta)
        const error = await new OpenRouterAdapter('k').complete(PEDIDO).catch((e) => e)
        expect(error).toBeInstanceOf(LLMError)
        expect(error.kind).toBe(kind)
      }
    })

    it.each(['content_policy_violation', 'refusal'])('%s → content_filter', async (tipo) => {
      for (const status of [200, 403]) {
        responderCon(conError(403, tipo), { status })
        const { finishReason, content } = await new OpenRouterAdapter('k').complete(PEDIDO)
        expect([finishReason, content]).toEqual(['content_filter', ''])
      }
    })

    it('`error: null` ⊥ es un error', async () => {
      responderCon({ error: null, choices: [{ message: { content: 'x' }, error: null }] })
      expect((await new OpenRouterAdapter('k').complete(PEDIDO)).content).toBe('x')
    })

    it('la clave ⊥ llega al mensaje', async () => {
      responderCon({ error: { code: 502, message: 'falló clave-inventada' } })
      const error = await new OpenRouterAdapter('clave-inventada').complete(PEDIDO).catch((e) => e)
      expect(error.kind).toBe('provider_error')
      expect(error.message).not.toContain('clave-inventada')
    })
  })

  it.each([
    ['in_flight_budget_exhausted', 'openrouter_in_flight_budget', 'rate_limit', true],
    ['weight_exceeds_budget', 'openrouter_credits', 'no_credits', false],
  ])('402 %s → %s: %s', async (reason, limit_source, kind, retryable) => {
    responderCon(
      { error: { code: 402, message: 'x', metadata: { reason, limit_source } } },
      { status: 402 }
    )
    const error = await new OpenRouterAdapter('k').complete(PEDIDO).catch((e) => e)
    expect(error).toMatchObject({ kind, retryable, status: 402 })
  })

  it('403 sin nada marcado (permisos, tope de la clave) sigue siendo auth', async () => {
    responderCon(
      { error: { code: 403, message: 'Key limit exceeded', metadata: { provider_name: 'x' } } },
      { status: 403 }
    )
    const error = await new OpenRouterAdapter('k').complete(PEDIDO).catch((e) => e)
    expect(error.kind).toBe('auth')
  })

  it('400 por un id que ⊥ existe → model_not_found', async () => {
    responderCon({ error: { message: 'x/y is not a valid model ID', code: 400 } }, { status: 400 })
    const error = await new OpenRouterAdapter('k').complete(PEDIDO).catch((e) => e)
    expect(error.kind).toBe('model_not_found')
  })

  it('404 porque el modelo ⊥ acepta herramientas → unsupported: el id está bien', async () => {
    responderCon(
      { error: { message: 'No endpoints found that support tool use. To learn more…', code: 404 } },
      { status: 404 }
    )
    const error = await new OpenRouterAdapter('k').complete(PEDIDO).catch((e) => e)
    expect(error).toMatchObject({ kind: 'unsupported', retryable: false })
    expect(httpDeLLMError(error).error).not.toMatch(/\bID\b/)
  })

  it('la clave ⊥ llega al mensaje, ni por un fallo de red ni por el cuerpo', async () => {
    const clave = 'clave-inventada'
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new TypeError(`Invalid header value: "Bearer ${clave}"`))
    )
    const deRed = await new OpenRouterAdapter(clave).complete(PEDIDO).catch((e) => e)
    expect(deRed.message).toBe('Invalid header value: "Bearer ***"')

    responderCon(`${clave} rechazada`, { status: 500 })
    const deCuerpo = await new OpenRouterAdapter(clave).complete(PEDIDO).catch((e) => e)
    expect(deCuerpo.message).toBe('OpenRouter respondió 500: *** rechazada')
  })

  it('200 sin choices ⊥ es una respuesta vacía: es malformed_response', async () => {
    responderCon({ choices: [] })
    const error = await new OpenRouterAdapter('k').complete(PEDIDO).catch((e) => e)
    expect(error).toBeInstanceOf(LLMError)
    expect(error.kind).toBe('malformed_response')
  })

  it('fallo de red → kind network, y es reintentable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('ECONNRESET')))
    const error = await new OpenRouterAdapter('k').complete(PEDIDO).catch((e) => e)
    expect(error.kind).toBe('network')
    expect(error.retryable).toBe(true)
  })

  it('llamada abortada por el llamador → kind canceled, ⊥ network ni reintentable', async () => {
    const fetchMock = vi.fn((_url: string, init: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        init.signal?.addEventListener('abort', () =>
          reject(new DOMException('abort', 'AbortError'))
        )
      })
    })
    vi.stubGlobal('fetch', fetchMock)
    const corte = new AbortController()

    const pendiente = new OpenRouterAdapter('k')
      .complete({ ...PEDIDO, signal: corte.signal })
      .catch((e) => e)
    corte.abort()
    const error = await pendiente

    expect(fetchMock.mock.calls[0][1].signal).toBe(corte.signal)
    expect(error).toBeInstanceOf(LLMError)
    expect(error.kind).toBe('canceled')
    expect(error.retryable).toBe(false)
  })

  it('sin API key falla al construirlo, ⊥ recién al llamar', () => {
    expect(() => new OpenRouterAdapter('')).toThrow(LLMError)
  })

  it('el cuerpo del error queda en el mensaje para el log, recortado', async () => {
    responderCon('x'.repeat(2000), { status: 500 })
    const error = await new OpenRouterAdapter('k').complete(PEDIDO).catch((e) => e)
    expect(error.message).toContain('OpenRouter respondió 500')
    expect(error.message.length).toBeLessThan(600)
  })
})

describe('httpDeLLMError — el mensaje correcto produce la acción correcta', () => {
  it.each([
    ['rate_limit', 429],
    ['no_credits', 402],
    ['auth', 400],
    ['model_not_found', 400],
    ['unsupported', 400],
    ['no_private_provider', 400],
    ['bad_request', 500],
    ['network', 502],
    ['provider_error', 502],
    ['malformed_response', 502],
    ['canceled', 499],
  ])('%s → HTTP %i', (kind, status) => {
    const e = new LLMError({ kind: kind as never, provider: 'openrouter', message: 'x' })
    expect(httpDeLLMError(e).status).toBe(status)
  })

  it('⊥ filtra el detalle del proveedor al usuario: puede traer el prompt', () => {
    const e = new LLMError({
      kind: 'provider_error',
      provider: 'openrouter',
      status: 500,
      message: 'OpenRouter respondió 500: {"prompt":"datos privados del usuario"}',
    })
    const { error } = httpDeLLMError(e)
    expect(error).not.toContain('datos privados')
    expect(error).not.toContain('prompt')
  })

  it('un rate limit ⊥ se le muestra al usuario como "algo se rompió"', () => {
    const e = new LLMError({ kind: 'rate_limit', provider: 'openrouter', message: 'x' })
    const { status, error } = httpDeLLMError(e)
    expect(status).toBe(429)
    expect(error.toLowerCase()).toContain('esperá')
  })
})
