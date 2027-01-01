import { describe, it, expect, vi, afterEach } from 'vitest'
import { GeminiAdapter } from '../../../supabase/functions/_shared/llm/gemini.ts'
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

const texto = (t: string) => ({ type: 'text', text: t })
const salida = (t: string) => ({ type: 'model_output', content: [texto(t)] })
const entrada = (t: string) => ({ type: 'user_input', content: [texto(t)] })

const OK = { status: 'completed', steps: [salida('x')] }
const PEDIDO = { model: 'gemini-x', messages: [{ role: 'user' as const, content: 'hola' }] }

const bodyDe = (fetchMock: ReturnType<typeof responderCon>) =>
  JSON.parse(fetchMock.mock.calls[0][1].body)

const completar = (messages: LLMMessage[]) =>
  new GeminiAdapter(CLAVE).complete({ model: 'gemini-x', messages })

const fallar = () => new GeminiAdapter(CLAVE).complete(PEDIDO).catch((e) => e)

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('GeminiAdapter — request', () => {
  it('store: false SIEMPRE: por defecto Google guarda la conversación', async () => {
    const fetchMock = responderCon(OK)
    await new GeminiAdapter(CLAVE).complete(PEDIDO)
    expect(bodyDe(fetchMock).store).toBe(false)
  })

  it('body y headers exactos, sin temperature', async () => {
    const fetchMock = responderCon(OK)

    await new GeminiAdapter(CLAVE).complete({
      model: 'gemini-x',
      messages: [
        { role: 'system', content: 'sé breve' },
        { role: 'user', content: 'hola' },
        { role: 'system', content: 'en español' },
      ],
      tools: [{ name: 'buscar', description: 'busca', parameters: { type: 'object' } }],
      temperature: 0.2,
      maxTokens: 50,
    })

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/interactions')
    expect(init.method).toBe('POST')
    expect(init.headers).toEqual({
      'x-goog-api-key': CLAVE,
      'Content-Type': 'application/json',
    })
    expect(bodyDe(fetchMock)).toEqual({
      model: 'gemini-x',
      input: [entrada('hola')],
      system_instruction: 'sé breve\n\nen español',
      tools: [
        { type: 'function', name: 'buscar', description: 'busca', parameters: { type: 'object' } },
      ],
      generation_config: { max_output_tokens: 50 },
      store: false,
    })
  })

  it('sin maxTokens, herramientas ni system, esos campos ⊥ viajan', async () => {
    const fetchMock = responderCon(OK)
    await new GeminiAdapter(CLAVE).complete(PEDIDO)
    expect(Object.keys(bodyDe(fetchMock))).toEqual(['model', 'input', 'store'])
  })

  it('las imágenes van en el user_input', async () => {
    const fetchMock = responderCon(OK)
    await completar([
      { role: 'user', content: '¿qué es?', imagenes: [{ mimeType: 'image/webp', data: 'QUJD' }] },
    ])
    expect(bodyDe(fetchMock).input).toEqual([
      {
        type: 'user_input',
        content: [{ type: 'image', mime_type: 'image/webp', data: 'QUJD' }, texto('¿qué es?')],
      },
    ])
  })
})

describe('GeminiAdapter — herramientas y estado', () => {
  const PASOS = [
    { type: 'thought', signature: 'firma' },
    salida('Busco.'),
    { type: 'function_call', id: 'f1', name: 'buscar', arguments: { q: 'a' } },
    { type: 'function_call', id: 'f2', name: 'leer', arguments: {} },
  ]
  const resultado = (id: string, name: string, t: string) => ({
    type: 'function_result',
    call_id: id,
    name,
    result: [texto(t)],
  })

  it('ida y vuelta: los pasos vuelven idénticos y cada resultado lleva su nombre', async () => {
    // Si la respuesta repitiera la entrada, ⊥ tiene que entrar al estado.
    responderCon({ status: 'requires_action', steps: [entrada('hola'), ...PASOS] })
    const vuelta = await completar([{ role: 'user', content: 'hola' }])

    expect(vuelta.finishReason).toBe('tool_calls')
    expect(vuelta.content).toBe('Busco.')
    expect(vuelta.toolCalls).toEqual([
      { id: 'f1', name: 'buscar', arguments: { q: 'a' } },
      { id: 'f2', name: 'leer', arguments: {} },
    ])
    expect(vuelta.estado).toEqual({ proveedor: 'gemini', datos: PASOS })

    const fetchMock = responderCon(OK)
    await completar([
      { role: 'user', content: 'hola' },
      {
        role: 'assistant',
        content: vuelta.content,
        toolCalls: vuelta.toolCalls,
        estado: vuelta.estado,
      },
      { role: 'tool', content: 'uno', toolCallId: 'f1' },
      { role: 'tool', content: 'dos', toolCallId: 'f2' },
    ])

    expect(bodyDe(fetchMock).input).toEqual([
      entrada('hola'),
      ...PASOS,
      resultado('f1', 'buscar', 'uno'),
      resultado('f2', 'leer', 'dos'),
    ])
  })

  it('el estado de otro proveedor se ignora y los pasos se arman de content y toolCalls', async () => {
    const fetchMock = responderCon(OK)
    await completar([
      { role: 'user', content: 'hola' },
      {
        role: 'assistant',
        content: 'Busco.',
        toolCalls: [{ id: 'f1', name: 'buscar', arguments: { q: 'a' } }],
        estado: { proveedor: 'claude', datos: [{ type: 'thinking' }] },
      },
      { role: 'tool', content: 'uno', toolCallId: 'f1' },
    ])

    expect(bodyDe(fetchMock).input).toEqual([
      entrada('hola'),
      salida('Busco.'),
      { type: 'function_call', id: 'f1', name: 'buscar', arguments: { q: 'a' } },
      resultado('f1', 'buscar', 'uno'),
    ])
  })

  it('argumentos que ⊥ son un objeto → {}', async () => {
    responderCon({
      status: 'requires_action',
      steps: [{ type: 'function_call', id: 'f1', name: 'buscar', arguments: 'roto' }],
    })
    expect((await completar([])).toolCalls[0].arguments).toEqual({})
  })

  it('incompleta ⊥ devuelve pedidos a medias ni estado que los repita', async () => {
    responderCon({ status: 'incomplete', steps: PASOS })
    const r = await completar([])
    expect(r.finishReason).toBe('length')
    expect(r.toolCalls).toEqual([])
    expect(r.estado).toBeUndefined()
  })
})

describe('GeminiAdapter — respuesta', () => {
  it('normaliza texto, modelo y uso (lo pensado cuenta como salida)', async () => {
    const steps = [salida('ho'), salida('la')]
    responderCon({
      status: 'completed',
      model: 'gemini-que-respondio',
      steps,
      usage: {
        total_input_tokens: 10,
        total_output_tokens: 4,
        total_thought_tokens: 3,
        total_tokens: 17,
      },
    })

    expect(await new GeminiAdapter(CLAVE).complete(PEDIDO)).toEqual({
      content: 'hola',
      toolCalls: [],
      model: 'gemini-que-respondio',
      finishReason: 'stop',
      usage: { promptTokens: 10, completionTokens: 7, totalTokens: 17 },
      estado: { proveedor: 'gemini', datos: steps },
    })
  })

  it('incompleta sin pasos → length y texto vacío', async () => {
    responderCon({ status: 'incomplete' })
    const r = await new GeminiAdapter(CLAVE).complete(PEDIDO)
    expect(r).toMatchObject({ content: '', finishReason: 'length' })
  })

  const BLOQUEADA = {
    content: '',
    toolCalls: [],
    model: 'gemini-x',
    finishReason: 'content_filter',
  }

  it.each([
    ['failed', 'safety'],
    ['failed', 'https://ejemplo.test/errors/recitation'],
    ['cancelled', 'PROHIBITED_CONTENT'],
  ])('%s por %s → content_filter, sin lanzar', async (status, code) => {
    responderCon({ status, errors: [{ code }] })
    expect(await new GeminiAdapter(CLAVE).complete(PEDIDO)).toEqual(BLOQUEADA)
  })

  it('un bloqueo que llega como error HTTP tampoco lanza', async () => {
    responderCon({ error: { code: 'blocklist', message: 'x' } }, { status: 400 })
    expect(await new GeminiAdapter(CLAVE).complete(PEDIDO)).toEqual(BLOQUEADA)
  })

  it.each([
    ['malformed_function_call', 'malformed_response'],
    ['rate_limit_exceeded', 'rate_limit'],
    ['model_not_found', 'model_not_found'],
    ['invalid_request', 'bad_request'],
    ['api_error', 'provider_error'],
  ])('failed con %s → %s', async (code, kind) => {
    responderCon({ status: 'failed', errors: [{ code }] })
    const error = await fallar()
    expect(error).toBeInstanceOf(LLMError)
    expect(error.kind).toBe(kind)
  })
})

describe('GeminiAdapter — errores', () => {
  it.each([
    [401, 'authentication', 'auth'],
    [403, 'permission_denied', 'auth'],
    [402, 'payment_required', 'no_credits'],
    [400, 'failed_precondition', 'no_credits'],
    [404, 'model_not_found', 'model_not_found'],
    [404, 'not_found', 'model_not_found'],
    [429, 'quota_exceeded', 'rate_limit'],
    [400, 'invalid_request', 'bad_request'],
    [500, 'api_error', 'provider_error'],
    [503, 'service_unavailable', 'provider_error'],
  ])('HTTP %i %s → %s', async (status, code, kind) => {
    responderCon({ error: { code, message: 'x' } }, { status })
    const error = await fallar()
    expect(error).toBeInstanceOf(LLMError)
    expect(error.kind).toBe(kind)
    expect(error.status).toBe(status)
    expect(error.provider).toBe('gemini')
  })

  // La forma que devolvió la API real ante una clave inventada: un array y `code` numérico.
  it.each([
    ['inválida', { message: 'API key not valid. Please pass a valid API key.' }],
    ['vencida', { message: 'API key expired. Please renew the API key.' }],
    ['rechazada con otro texto', { message: 'x', details: [{ reason: 'API_KEY_INVALID' }] }],
  ])('clave %s (400 INVALID_ARGUMENT) → auth', async (_caso, datos) => {
    responderCon([{ error: { code: 400, status: 'INVALID_ARGUMENT', ...datos } }], { status: 400 })
    expect((await fallar()).kind).toBe('auth')
  })

  it('un cuerpo que ⊥ es JSON se clasifica por el status, recortado y sin la clave', async () => {
    responderCon(`${CLAVE} ${'x'.repeat(2000)}`, { status: 502 })
    const { kind, message } = await fallar()
    expect(kind).toBe('provider_error')
    expect(message).toContain('Gemini respondió 502')
    expect(message).not.toContain(CLAVE)
    expect(message.length).toBeLessThan(600)
  })

  it.each([
    ['sin status', { steps: [] }],
    ['completed sin steps', { status: 'completed' }],
    ['steps que ⊥ es un array', { status: 'completed', steps: 'x' }],
  ])('200 %s → malformed_response', async (_caso, cuerpo) => {
    responderCon(cuerpo)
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
    const pendiente = new GeminiAdapter(CLAVE)
      .complete({ ...PEDIDO, signal: corte.signal })
      .catch((e) => e)
    corte.abort()
    expect((await pendiente).kind).toBe('canceled')
    expect(fetchMock.mock.calls[0][1].signal).toBe(corte.signal)
  })

  it('sin API key falla al construirlo', () => {
    expect(() => new GeminiAdapter('')).toThrow(LLMError)
  })
})
