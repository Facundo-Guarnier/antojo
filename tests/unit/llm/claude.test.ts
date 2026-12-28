import { describe, it, expect, vi, afterEach } from 'vitest'
import { ClaudeAdapter } from '../../../supabase/functions/_shared/llm/claude.ts'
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

const OK = { content: [{ type: 'text', text: 'x' }], stop_reason: 'end_turn' }
const PEDIDO = { model: 'claude-x', messages: [{ role: 'user' as const, content: 'hola' }] }
const texto = (t: string) => ({ type: 'text', text: t })

const bodyDe = (fetchMock: ReturnType<typeof responderCon>) =>
  JSON.parse(fetchMock.mock.calls[0][1].body)

const completar = (messages: LLMMessage[]) =>
  new ClaudeAdapter(CLAVE).complete({ model: 'claude-x', messages })

const fallar = () => new ClaudeAdapter(CLAVE).complete(PEDIDO).catch((e) => e)

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('ClaudeAdapter — request', () => {
  it('body y headers exactos, sin temperature, thinking ni tool_choice', async () => {
    const fetchMock = responderCon(OK)

    await new ClaudeAdapter(CLAVE).complete({
      model: 'claude-x',
      messages: [
        { role: 'system', content: 'sé breve' },
        { role: 'user', content: 'hola' },
        { role: 'system', content: 'en español' },
      ],
      tools: [{ name: 'buscar', description: 'busca', parameters: { type: 'object' } }],
      temperature: 0.2,
    })

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://api.anthropic.com/v1/messages')
    expect(init.method).toBe('POST')
    expect(init.headers).toEqual({
      'x-api-key': CLAVE,
      'anthropic-version': '2026-10-21',
      'Content-Type': 'application/json',
    })
    expect(bodyDe(fetchMock)).toEqual({
      model: 'claude-x',
      max_tokens: 16000,
      system: 'sé breve\n\nen español',
      messages: [{ role: 'user', content: [texto('hola')] }],
      tools: [{ name: 'buscar', description: 'busca', input_schema: { type: 'object' } }],
    })
  })

  it('maxTokens reemplaza el tope por defecto', async () => {
    const fetchMock = responderCon(OK)
    await new ClaudeAdapter(CLAVE).complete({ ...PEDIDO, maxTokens: 50 })
    expect(bodyDe(fetchMock).max_tokens).toBe(50)
  })

  it('las imágenes van antes del texto, y sin texto ⊥ hay bloque vacío', async () => {
    const fetchMock = responderCon(OK)
    const imagenes = [{ mimeType: 'image/jpeg', data: 'QUJD' }]
    await completar([
      { role: 'user', content: '¿qué es?', imagenes },
      { role: 'user', content: '', imagenes },
    ])

    const imagen = {
      type: 'image',
      source: { type: 'base64', media_type: 'image/jpeg', data: 'QUJD' },
    }
    expect(bodyDe(fetchMock).messages).toEqual([
      { role: 'user', content: [imagen, texto('¿qué es?')] },
      { role: 'user', content: [imagen] },
    ])
  })

  it('un historial que arranca con assistant recibe un user antes; los vacíos se omiten', async () => {
    const fetchMock = responderCon(OK)
    await completar([
      { role: 'user', content: '' },
      { role: 'assistant', content: 'seguimos' },
      { role: 'assistant', content: '' },
      { role: 'user', content: 'dale' },
    ])

    expect(bodyDe(fetchMock).messages).toEqual([
      { role: 'user', content: [texto('(continuación)')] },
      { role: 'assistant', content: [texto('seguimos')] },
      { role: 'user', content: [texto('dale')] },
    ])
  })

  // Claude 4.6 en adelante: «The conversation must end with a user message» (400).
  it('un historial que termina con assistant recibe un user después', async () => {
    const fetchMock = responderCon(OK)
    await completar([
      { role: 'user', content: 'hola' },
      { role: 'assistant', content: 'seguimos' },
      { role: 'user', content: ' ' },
    ])

    expect(bodyDe(fetchMock).messages).toEqual([
      { role: 'user', content: [texto('hola')] },
      { role: 'assistant', content: [texto('seguimos')] },
      { role: 'user', content: [texto('(continuación)')] },
    ])
  })
})

describe('ClaudeAdapter — herramientas y estado', () => {
  const BLOQUES = [
    { type: 'thinking', thinking: '', signature: 'firma' },
    { type: 'text', text: 'Busco.' },
    { type: 'tool_use', id: 't1', name: 'buscar', input: { q: 'a' } },
    { type: 'tool_use', id: 't2', name: 'leer', input: {} },
  ]

  it('ida y vuelta: los bloques vuelven idénticos y los resultados van juntos', async () => {
    responderCon({ content: BLOQUES, stop_reason: 'tool_use' })
    const vuelta = await completar([{ role: 'user', content: 'hola' }])

    expect(vuelta.finishReason).toBe('tool_calls')
    expect(vuelta.content).toBe('Busco.')
    expect(vuelta.toolCalls).toEqual([
      { id: 't1', name: 'buscar', arguments: { q: 'a' } },
      { id: 't2', name: 'leer', arguments: {} },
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
      { role: 'tool', content: 'uno', toolCallId: 't1' },
      { role: 'tool', content: 'dos', toolCallId: 't2' },
    ])

    expect(bodyDe(fetchMock).messages.slice(1)).toEqual([
      { role: 'assistant', content: BLOQUES },
      {
        role: 'user',
        content: [
          { type: 'tool_result', tool_use_id: 't1', content: 'uno' },
          { type: 'tool_result', tool_use_id: 't2', content: 'dos' },
        ],
      },
    ])
  })

  it('el estado de otro proveedor se ignora y el mensaje se arma de content y toolCalls', async () => {
    const fetchMock = responderCon(OK)
    await completar([
      { role: 'user', content: 'hola' },
      {
        role: 'assistant',
        content: 'Busco.',
        toolCalls: [{ id: 't1', name: 'buscar', arguments: { q: 'a' } }],
        estado: { proveedor: 'gemini', datos: [{ type: 'thought' }] },
      },
      { role: 'tool', content: 'uno', toolCallId: 't1' },
    ])

    expect(bodyDe(fetchMock).messages[1]).toEqual({
      role: 'assistant',
      content: [texto('Busco.'), { type: 'tool_use', id: 't1', name: 'buscar', input: { q: 'a' } }],
    })
  })

  it('cortada por max_tokens ⊥ devuelve pedidos a medias ni estado que los repita', async () => {
    responderCon({ content: BLOQUES, stop_reason: 'max_tokens' })
    const resultado = await completar([{ role: 'user', content: 'hola' }])
    expect(resultado.finishReason).toBe('length')
    expect(resultado.toolCalls).toEqual([])
    expect(resultado.estado).toBeUndefined()
  })
})

describe('ClaudeAdapter — respuesta', () => {
  it('normaliza texto, modelo y uso (la caché cuenta como entrada)', async () => {
    const content = [texto('ho'), texto('la')]
    responderCon({
      content,
      model: 'claude-que-respondio',
      stop_reason: 'stop_sequence',
      usage: {
        input_tokens: 10,
        cache_creation_input_tokens: 5,
        cache_read_input_tokens: 2,
        output_tokens: 4,
      },
    })

    expect(await new ClaudeAdapter(CLAVE).complete(PEDIDO)).toEqual({
      content: 'hola',
      toolCalls: [],
      model: 'claude-que-respondio',
      finishReason: 'stop',
      usage: { promptTokens: 17, completionTokens: 4, totalTokens: 21 },
      estado: { proveedor: 'claude', datos: content },
    })
  })

  it.each([
    ['sin texto', []],
    ['a mitad de la respuesta: lo escrito se descarta', [texto('Primero hay que')]],
  ])('refusal %s → content_filter vacío, sin lanzar', async (_caso, content) => {
    responderCon({ content, stop_reason: 'refusal' })
    const resultado = await new ClaudeAdapter(CLAVE).complete(PEDIDO)
    expect(resultado).toEqual({
      content: '',
      toolCalls: [],
      model: 'claude-x',
      finishReason: 'content_filter',
    })
  })

  it('el 400 del filtro de contenido → content_filter vacío, sin lanzar', async () => {
    const error = { type: 'invalid_request_error' }
    responderCon(
      { type: 'error', error: { ...error, message: 'Output blocked by content filtering policy' } },
      { status: 400 }
    )
    expect(await new ClaudeAdapter(CLAVE).complete(PEDIDO)).toEqual({
      content: '',
      toolCalls: [],
      model: 'claude-x',
      finishReason: 'content_filter',
    })
  })

  it('un stop_reason desconocido → unknown', async () => {
    responderCon({ content: [], stop_reason: 'pause_turn' })
    expect((await new ClaudeAdapter(CLAVE).complete(PEDIDO)).finishReason).toBe('unknown')
  })
})

describe('ClaudeAdapter — errores', () => {
  it.each([
    [401, 'auth'],
    [403, 'auth'],
    [402, 'no_credits'],
    [404, 'model_not_found'],
    [429, 'rate_limit'],
    [400, 'bad_request'],
    [413, 'bad_request'],
    [500, 'provider_error'],
    [529, 'provider_error'],
  ])('HTTP %i → %s', async (status, kind) => {
    responderCon('boom', { status })
    const error = await fallar()
    expect(error).toBeInstanceOf(LLMError)
    expect(error.kind).toBe(kind)
    expect(error.status).toBe(status)
    expect(error.provider).toBe('claude')
  })

  it.each([
    [400, { message: 'Your credit balance is too low to access the API.' }],
    [400, { message: 'You have reached your specified API usage limits. You will regain…' }],
    [400, { message: 'You have reached your specified workspace API usage limits. You will…' }],
    [
      429,
      {
        type: 'rate_limit_error',
        message: 'You have reached your API usage limits: …',
        details: { error_code: 'enforced_spend_limit_reached' },
      },
    ],
  ])('HTTP %i por saldo o tope de gasto → no_credits, ⊥ se reintenta', async (status, error) => {
    responderCon({ type: 'error', error }, { status })
    expect(await fallar()).toMatchObject({ kind: 'no_credits', retryable: false })
  })

  it('el cuerpo va recortado al mensaje y sin la clave', async () => {
    responderCon(`${CLAVE} ${'x'.repeat(2000)}`, { status: 500 })
    const { message } = await fallar()
    expect(message).toContain('Claude respondió 500')
    expect(message).not.toContain(CLAVE)
    expect(message.length).toBeLessThan(600)
  })

  it.each([
    ['sin content', { stop_reason: 'end_turn' }],
    ['null', null],
    ['content con basura', { content: [null] }],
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

  it('fallo de red → network', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('ECONNRESET')))
    expect((await fallar()).kind).toBe('network')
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
    const pendiente = new ClaudeAdapter(CLAVE)
      .complete({ ...PEDIDO, signal: corte.signal })
      .catch((e) => e)
    corte.abort()
    expect((await pendiente).kind).toBe('canceled')
    expect(fetchMock.mock.calls[0][1].signal).toBe(corte.signal)
  })

  it('sin API key falla al construirlo', () => {
    expect(() => new ClaudeAdapter('')).toThrow(LLMError)
  })
})
