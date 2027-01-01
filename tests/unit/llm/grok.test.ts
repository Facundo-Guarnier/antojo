import { describe, it, expect, vi, afterEach } from 'vitest'
import { GrokAdapter } from '../../../supabase/functions/_shared/llm/grok.ts'
import { LLMError, type LLMMessage } from '../../../supabase/functions/_shared/llm/types.ts'

const CLAVE = 'clave-inventada'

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

const mensaje = (t: string) => ({
  type: 'message',
  role: 'assistant',
  content: [{ type: 'output_text', text: t, annotations: [] }],
})
const entrada = (t: string) => ({ role: 'user', content: [{ type: 'input_text', text: t }] })

const OK = { status: 'completed', output: [mensaje('x')] }
const PEDIDO = { model: 'grok-x', messages: [{ role: 'user' as const, content: 'hola' }] }

const bodyDe = (fetchMock: ReturnType<typeof responderCon>) =>
  JSON.parse(fetchMock.mock.calls[0][1].body)

const completar = (messages: LLMMessage[]) =>
  new GrokAdapter(CLAVE).complete({ model: 'grok-x', messages })

const fallar = () => new GrokAdapter(CLAVE).complete(PEDIDO).catch((e) => e)

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('GrokAdapter — request', () => {
  it('store: false e include SIEMPRE: sin ellos xAI guarda la respuesta y el razonamiento', async () => {
    const fetchMock = responderCon(OK)
    await new GrokAdapter(CLAVE).complete(PEDIDO)
    expect(bodyDe(fetchMock)).toEqual({
      model: 'grok-x',
      input: [entrada('hola')],
      store: false,
      include: ['reasoning.encrypted_content'],
    })
  })

  it('body y headers exactos', async () => {
    const fetchMock = responderCon(OK)

    await new GrokAdapter(CLAVE).complete({
      model: 'grok-x',
      messages: [
        { role: 'system', content: 'sé breve' },
        { role: 'user', content: 'hola' },
        { role: 'assistant', content: '' },
      ],
      tools: [{ name: 'buscar', description: 'busca', parameters: { type: 'object' } }],
      temperature: 0,
      maxTokens: 50,
    })

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://api.grok.com/v1/responses')
    expect(init.method).toBe('POST')
    expect(init.headers).toEqual({
      Authorization: `Bearer ${CLAVE}`,
      'Content-Type': 'application/json',
    })
    expect(bodyDe(fetchMock)).toEqual({
      model: 'grok-x',
      input: [{ role: 'system', content: 'sé breve' }, entrada('hola')],
      tools: [
        { type: 'function', name: 'buscar', description: 'busca', parameters: { type: 'object' } },
      ],
      temperature: 0,
      max_output_tokens: 50,
      store: false,
      include: ['reasoning.encrypted_content'],
    })
  })

  it('las imágenes van como data URL, y sin texto ⊥ hay parte vacía', async () => {
    const fetchMock = responderCon(OK)
    const imagenes = [{ mimeType: 'image/webp', data: 'QUJD' }]
    await completar([
      { role: 'user', content: '¿qué es?', imagenes },
      { role: 'user', content: '', imagenes },
    ])
    const imagen = { type: 'input_image', image_url: 'data:image/webp;base64,QUJD' }
    expect(bodyDe(fetchMock).input).toEqual([
      { role: 'user', content: [imagen, { type: 'input_text', text: '¿qué es?' }] },
      { role: 'user', content: [imagen] },
    ])
  })
})

describe('GrokAdapter — herramientas y estado', () => {
  const ITEMS = [
    {
      type: 'reasoning',
      id: 'rs_1',
      summary: [],
      encrypted_content: 'cifrado',
      status: 'completed',
    },
    mensaje('Busco.'),
    { type: 'function_call', id: 'fc_1', call_id: 'c1', name: 'buscar', arguments: '{"q":"a"}' },
    { type: 'function_call', id: 'fc_2', call_id: 'c2', name: 'leer', arguments: '{}' },
  ]
  const resultado = (id: string, output: string) => ({
    type: 'function_call_output',
    call_id: id,
    output,
  })

  it('ida y vuelta: los ítems vuelven idénticos y cada resultado lleva su call_id', async () => {
    responderCon({ status: 'completed', output: ITEMS })
    const vuelta = await completar([{ role: 'user', content: 'hola' }])

    expect(vuelta.finishReason).toBe('tool_calls')
    expect(vuelta.content).toBe('Busco.')
    expect(vuelta.toolCalls).toEqual([
      { id: 'c1', name: 'buscar', arguments: { q: 'a' } },
      { id: 'c2', name: 'leer', arguments: {} },
    ])

    const fetchMock = responderCon(OK)
    await completar([
      { role: 'user', content: 'hola' },
      {
        role: 'assistant',
        content: vuelta.content,
        toolCalls: vuelta.toolCalls,
        estado: vuelta.estado,
      },
      { role: 'tool', content: 'uno', toolCallId: 'c1' },
      { role: 'tool', content: 'dos', toolCallId: 'c2' },
    ])

    expect(bodyDe(fetchMock).input).toEqual([
      entrada('hola'),
      ...ITEMS,
      resultado('c1', 'uno'),
      resultado('c2', 'dos'),
    ])
  })

  it('el estado de otro proveedor se ignora y los ítems se arman de content y toolCalls', async () => {
    const fetchMock = responderCon(OK)
    await completar([
      { role: 'user', content: 'hola' },
      {
        role: 'assistant',
        content: 'Busco.',
        toolCalls: [{ id: 'c1', name: 'buscar', arguments: { q: 'a' } }],
        estado: { proveedor: 'claude', datos: [{ type: 'thinking' }] },
      },
      { role: 'tool', content: 'uno', toolCallId: 'c1' },
    ])

    expect(bodyDe(fetchMock).input).toEqual([
      entrada('hola'),
      { role: 'assistant', content: 'Busco.' },
      { type: 'function_call', call_id: 'c1', name: 'buscar', arguments: '{"q":"a"}' },
      resultado('c1', 'uno'),
    ])
  })

  it.each([
    ['JSON roto', '{"q":'],
    ['un array', '[1]'],
    ['ausentes', undefined],
  ])('argumentos: %s → {}, sin lanzar ni loguear el texto', async (_caso, args) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    responderCon({
      status: 'completed',
      output: [{ type: 'function_call', call_id: 'c1', name: 'buscar', arguments: args }],
    })
    expect((await completar([])).toolCalls[0].arguments).toEqual({})
    expect(JSON.stringify(log.mock.calls)).not.toContain('{\\"q')
  })

  it('al log ⊥ va el nombre de la tool: lo escribe el modelo, con lo que leyó', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    responderCon({
      status: 'completed',
      output: [{ type: 'function_call', call_id: 'c1', name: 'texto privado', arguments: '{roto' }],
    })
    await completar([])
    expect(log).toHaveBeenCalledOnce()
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/texto privado|roto/)
    log.mockRestore()
  })

  it('incompleta ⊥ devuelve pedidos a medias ni estado que los repita', async () => {
    responderCon({
      status: 'incomplete',
      incomplete_details: { reason: 'max_output_tokens' },
      output: ITEMS,
    })
    const r = await completar([])
    expect(r.finishReason).toBe('length')
    expect(r.toolCalls).toEqual([])
    expect(r.estado).toBeUndefined()
  })
})

describe('GrokAdapter — respuesta', () => {
  it('normaliza texto, modelo y uso; nada de la forma de xAI cruza', async () => {
    const output = [mensaje('ho'), mensaje('la')]
    responderCon({
      status: 'completed',
      model: 'grok-que-respondio',
      output,
      error: null,
      incomplete_details: null,
      usage: { input_tokens: 10, output_tokens: 7, total_tokens: 17 },
    })

    expect(await new GrokAdapter(CLAVE).complete(PEDIDO)).toEqual({
      content: 'hola',
      toolCalls: [],
      model: 'grok-que-respondio',
      finishReason: 'stop',
      usage: { promptTokens: 10, completionTokens: 7, totalTokens: 17 },
      estado: { proveedor: 'grok', datos: output },
    })
  })

  // Los números del ejemplo de la referencia de xAI: 32 + 9 + 110 razonados = 151.
  it('lo razonado cuenta como salida aunque `output_tokens` ⊥ lo sume', async () => {
    responderCon({
      ...OK,
      usage: {
        input_tokens: 32,
        output_tokens: 9,
        output_tokens_details: { reasoning_tokens: 110 },
        total_tokens: 151,
      },
    })
    const { usage } = await new GrokAdapter(CLAVE).complete(PEDIDO)
    expect(usage).toEqual({ promptTokens: 32, completionTokens: 119, totalTokens: 151 })
  })

  it('un status desconocido → unknown', async () => {
    responderCon({ status: 'in_progress', output: [] })
    expect((await new GrokAdapter(CLAVE).complete(PEDIDO)).finishReason).toBe('unknown')
  })

  const BLOQUEADA = { content: '', toolCalls: [], model: 'grok-x', finishReason: 'content_filter' }

  it.each([
    [
      'incompleta por content_filter: lo escrito se descarta',
      {
        status: 'incomplete',
        incomplete_details: { reason: 'content_filter' },
        output: [mensaje('Primero hay que')],
      },
    ],
    [
      'con una parte refusal',
      {
        status: 'completed',
        output: [
          { type: 'message', role: 'assistant', content: [{ type: 'refusal', refusal: 'no' }] },
        ],
      },
    ],
  ])('%s → content_filter vacío, sin lanzar', async (_caso, cuerpo) => {
    responderCon(cuerpo)
    expect(await new GrokAdapter(CLAVE).complete(PEDIDO)).toEqual(BLOQUEADA)
  })

  it.each([400, 403])('HTTP %i por las reglas de uso → content_filter, ⊥ auth', async (status) => {
    responderCon({ code: 'x', error: 'Content violates usage guidelines.' }, { status })
    expect(await new GrokAdapter(CLAVE).complete(PEDIDO)).toEqual(BLOQUEADA)
  })
})

describe('GrokAdapter — errores', () => {
  it.each([
    [401, 'auth'],
    [403, 'auth'],
    [402, 'no_credits'],
    [404, 'model_not_found'],
    [429, 'rate_limit'],
    [400, 'bad_request'],
    [422, 'bad_request'],
    [500, 'provider_error'],
    [529, 'provider_error'],
  ])('HTTP %i → %s', async (status, kind) => {
    responderCon('boom', { status })
    const error = await fallar()
    expect(error).toBeInstanceOf(LLMError)
    expect(error.kind).toBe(kind)
    expect(error.status).toBe(status)
    expect(error.provider).toBe('grok')
  })

  it.each([
    ['clave inválida', 400, 'Incorrect API key provided.', 'auth'],
    [
      'sin saldo',
      429,
      'Your team has either used all available credits or reached its monthly spending limit.',
      'no_credits',
    ],
    ['sin saldo', 403, 'Your team does not have any credits yet.', 'no_credits'],
    [
      'modelo sin herramientas',
      400,
      'Client-side tools are not supported by this model.',
      'unsupported',
    ],
    [
      'razonamiento alterado',
      400,
      'Could not decrypt the provided encrypted_content',
      'bad_request',
    ],
  ])('%s (HTTP %i) → según el texto', async (_caso, status, error, kind) => {
    responderCon({ code: 'x', error }, { status })
    expect((await fallar()).kind).toBe(kind)
  })

  it('una subida brusca (`slow_down`) se puede reintentar; sin saldo, ⊥', async () => {
    responderCon({ code: 'slow_down', error: 'x' }, { status: 429 })
    expect(await fallar()).toMatchObject({ kind: 'rate_limit', retryable: true })
    responderCon({ error: 'used all available credits' }, { status: 429 })
    expect(await fallar()).toMatchObject({ kind: 'no_credits', retryable: false })
  })

  it('el cuerpo va recortado al mensaje y sin la clave', async () => {
    responderCon(`${CLAVE} ${'x'.repeat(2000)}`, { status: 500 })
    const { message } = await fallar()
    expect(message).toContain('Grok respondió 500')
    expect(message).not.toContain(CLAVE)
    expect(message.length).toBeLessThan(600)
  })

  it('200 con `error` → provider_error, sin la clave', async () => {
    responderCon({ status: 'completed', output: [], error: { message: `falló ${CLAVE}` } })
    const error = await fallar()
    expect(error.kind).toBe('provider_error')
    expect(error.message).not.toContain(CLAVE)
  })

  it.each([
    ['sin output', { status: 'completed' }],
    ['null', null],
    ['output con basura', { status: 'completed', output: [null] }],
  ])('200 %s → malformed_response', async (_caso, cuerpo) => {
    responderCon(cuerpo)
    expect((await fallar()).kind).toBe('malformed_response')
  })

  it('200 que ⊥ es JSON → malformed_response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true, json: () => Promise.reject(new SyntaxError('x')) })
    )
    expect((await fallar()).kind).toBe('malformed_response')
  })

  it('fallo de red → network, sin la clave en el mensaje', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error(`header inválido: ${CLAVE}`)))
    const error = await fallar()
    expect(error.kind).toBe('network')
    expect(error.message).not.toContain(CLAVE)
  })

  it('abortada por el llamador → canceled', async () => {
    const fetchMock = vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(new DOMException('a', 'AbortError')))
        })
    )
    vi.stubGlobal('fetch', fetchMock)
    const corte = new AbortController()
    const pendiente = new GrokAdapter(CLAVE)
      .complete({ ...PEDIDO, signal: corte.signal })
      .catch((e) => e)
    corte.abort()
    expect((await pendiente).kind).toBe('canceled')
    expect(fetchMock.mock.calls[0][1].signal).toBe(corte.signal)
  })

  it('sin API key falla al construirlo', () => {
    expect(() => new GrokAdapter('')).toThrow(LLMError)
  })
})
