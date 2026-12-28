// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { cifrarClave, descifrarClave } from '../../../supabase/functions/_shared/cifrado.ts'
import { MAXIMO_DE_TOKENS } from '../../../supabase/functions/_shared/interpretacion.ts'
import { TOPE_DE_LA_IA_MS } from '../../../supabase/functions/_shared/modelo-ia.ts'
import { guardarClaveIA } from '../../../supabase/functions/guardar-clave-ia/guardar.ts'
import { interpretarComida } from '../../../supabase/functions/interpretar-comida/interpretar.ts'
import { probarModeloIA } from '../../../supabase/functions/probar-modelo-ia/probar.ts'
import {
  ANA,
  BETO,
  CATALOGO,
  CLAVE,
  claudeAnota,
  ENTORNO,
  ID_MODELO,
  MAESTRA,
  montarServidor,
  openrouterAnota,
  ORIGEN,
  pedir,
} from './_servidor.ts'

let log: MockInstance
beforeEach(() => {
  log = vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const leer = async (r: Response) => ({ status: r.status, cuerpo: await r.json() })
const logueado = () => log.mock.calls.flat().map(String).join('\n')

const TEXTO = 'dos huevos con mostaza secreta'
const ANOTADO = {
  items: [{ fragmento: 'dos huevos', alimento: 2, porcion: 1, cantidad: 2, kcal: 155 }],
}

const modelo = (cambios = {}) => ({
  id: ID_MODELO,
  dueno: ANA,
  proveedor: 'claude',
  modelo: 'modelo-de-prueba',
  predeterminado: true,
  probado_en: null,
  ...cambios,
})
const claveDe = async (dueno = ANA, proveedor: 'claude' | 'openrouter' = 'claude') => ({
  dueno,
  proveedor,
  cifrada: await cifrarClave(CLAVE, { dueno, proveedor }, MAESTRA),
})

const FUNCTIONS = [
  ['guardar-clave-ia', guardarClaveIA, { proveedor: 'claude', clave: CLAVE }],
  ['probar-modelo-ia', probarModeloIA, { id: ID_MODELO }],
  ['interpretar-comida', interpretarComida, { texto: TEXTO }],
] as const

describe.each(FUNCTIONS)('%s: quién puede', (_nombre, atender, cuerpo) => {
  it.each([
    ['sin pase', null],
    ['con un pase que Auth no reconoce', 'otro-pase'],
  ])('%s no pasa', async (_caso, pase) => {
    const { alProveedor } = montarServidor()
    const r = await leer(await atender(pedir(cuerpo, { pase }), ENTORNO))
    expect(r).toMatchObject({ status: 401, cuerpo: { code: 'SIN_SESION' } })
    expect(alProveedor).toHaveLength(0)
  })

  it.each([
    ['sin_acceso', 'SIN_ACCESO'],
    ['sin_consentimiento', 'SIN_CONSENTIMIENTO'],
  ])('si la base dice %s, no sigue', async (message, code) => {
    const { aLaBase, alProveedor } = montarServidor({
      base: {
        'POST rpc/exigir_escritura': () =>
          new Response(JSON.stringify({ code: '42501', message }), { status: 403 }),
      },
    })
    const r = await leer(await atender(pedir(cuerpo), ENTORNO))
    expect(r).toMatchObject({ status: 403, cuerpo: { code } })
    expect(aLaBase).toHaveLength(2)
    expect(alProveedor).toHaveLength(0)
  })

  it('usa el pase de la persona en toda llamada a la base', async () => {
    const { aLaBase } = montarServidor()
    await atender(pedir(cuerpo), ENTORNO)
    expect(aLaBase.length).toBeGreaterThan(2)
    for (const { cabeceras } of aLaBase) {
      expect(cabeceras.get('Authorization')).toBe('Bearer pase-de-ana')
      expect(cabeceras.get('apikey')).toBe(ENTORNO.claveAnonima)
    }
  })

  it('una falla de la base no muestra el detalle', async () => {
    montarServidor({
      base: {
        'POST rpc/exigir_escritura': () =>
          new Response(JSON.stringify({ code: 'XX000', message: `fila de ${TEXTO}` }), {
            status: 500,
          }),
      },
    })
    const r = await leer(await atender(pedir(cuerpo), ENTORNO))
    expect(r).toMatchObject({ status: 500, cuerpo: { code: 'ERROR_INTERNO' } })
    expect(JSON.stringify(r.cuerpo) + logueado()).not.toContain('mostaza')
  })

  it('un cuerpo que no es un objeto JSON se rechaza sin repetirlo', async () => {
    montarServidor()
    for (const crudo of [`{"clave": ${CLAVE}`, '[]', 'null', `"${'x'.repeat(10_001)}"`]) {
      const r = await leer(await atender(pedir(crudo), ENTORNO))
      expect(r).toMatchObject({ status: 400, cuerpo: { code: 'bad_request' } })
    }
    expect(logueado()).not.toContain(CLAVE)
  })
})

describe('orígenes', () => {
  const contestar = (origen: string | null, metodo: string, entorno = ENTORNO) => {
    montarServidor()
    return guardarClaveIA(pedir({ proveedor: 'claude', clave: CLAVE }, { origen, metodo }), entorno)
  }

  it('contesta al sitio de la app', async () => {
    for (const metodo of ['OPTIONS', 'POST']) {
      const r = await contestar(ORIGEN, metodo)
      expect(r.ok).toBe(true)
      expect(r.headers.get('Access-Control-Allow-Origin')).toBe(ORIGEN)
      expect(r.headers.get('Vary')).toBe('Origin')
    }
  })

  it.each(['https://ajeno.test', `${ORIGEN}.ajeno.test`, 'http://localhost:5184', 'null', ''])(
    'no contesta a «%s» en producción',
    async (origen) => {
      for (const metodo of ['OPTIONS', 'POST']) {
        const r = await contestar(origen || 'x', metodo)
        expect(r.status).toBe(403)
        expect(r.headers.get('Access-Control-Allow-Origin')).toBeNull()
      }
    }
  )

  it('sin la variable no entra ningún sitio', async () => {
    expect((await contestar(ORIGEN, 'POST', { ...ENTORNO, origenes: '' })).status).toBe(403)
  })

  it('en local suma localhost, y nada más', async () => {
    const local = { ...ENTORNO, url: 'http://kong:8000' }
    expect((await contestar('http://localhost:5184', 'POST', local)).status).toBe(200)
    expect((await contestar('http://localhost.ajeno.test', 'POST', local)).status).toBe(403)
  })

  it('solo acepta POST', async () => {
    expect((await contestar(ORIGEN, 'GET')).status).toBe(405)
  })
})

describe('guardar-clave-ia', () => {
  it('guarda la clave cifrada, a nombre de quien dice Auth', async () => {
    const { aLaBase } = montarServidor()
    const r = await leer(
      await guardarClaveIA(
        pedir({ proveedor: 'claude', clave: `  ${CLAVE}\n`, dueno: BETO }),
        ENTORNO
      )
    )
    expect(r).toEqual({ status: 200, cuerpo: { proveedor: 'claude', pista: 'wxyz' } })

    const { url, cuerpo, cabeceras } = aLaBase.at(-1)!
    expect(url.pathname + url.search).toBe('/rest/v1/claves_ia?on_conflict=dueno,proveedor')
    expect(cabeceras.get('Prefer')).toContain('resolution=merge-duplicates')
    const fila = cuerpo as Record<string, string>
    expect(Object.keys(fila).sort()).toEqual(['cifrada', 'dueno', 'pista', 'proveedor'])
    expect(fila).toMatchObject({ dueno: ANA, proveedor: 'claude', pista: 'wxyz' })
    expect(JSON.stringify(fila)).not.toContain(CLAVE)
    expect(await descifrarClave(fila.cifrada, { dueno: ANA, proveedor: 'claude' }, MAESTRA)).toBe(
      CLAVE
    )
  })

  it.each([
    ['un proveedor que no está', { proveedor: 'otro', clave: CLAVE }],
    ['uno heredado de Object', { proveedor: 'constructor', clave: CLAVE }],
    ['sin clave', { proveedor: 'claude' }],
    ['una corta', { proveedor: 'claude', clave: 'corta' }],
    ['una enorme', { proveedor: 'claude', clave: 'x'.repeat(501) }],
    ['con un salto de línea', { proveedor: 'claude', clave: `${CLAVE}\nX-Otro: 1` }],
  ])('rechaza %s', async (_caso, cuerpo) => {
    const { aLaBase } = montarServidor()
    const r = await leer(await guardarClaveIA(pedir(cuerpo), ENTORNO))
    expect(r).toMatchObject({ status: 400, cuerpo: { code: 'bad_request' } })
    expect(aLaBase.some((l) => l.url.pathname.includes('claves_ia'))).toBe(false)
  })

  it('si falla, la clave no aparece ni en la respuesta ni en el log', async () => {
    montarServidor({
      base: { 'POST claves_ia': () => new Response(`falló con ${CLAVE}`, { status: 500 }) },
    })
    const r = await leer(
      await guardarClaveIA(pedir({ proveedor: 'claude', clave: CLAVE }), ENTORNO)
    )
    expect(r).toMatchObject({ status: 500, cuerpo: { code: 'ERROR_INTERNO' } })
    expect(JSON.stringify(r.cuerpo) + logueado()).not.toContain(CLAVE)
  })

  it('sin la clave maestra no guarda nada', async () => {
    const { aLaBase } = montarServidor()
    const r = await guardarClaveIA(pedir({ proveedor: 'claude', clave: CLAVE }), {
      ...ENTORNO,
      claveMaestra: '',
    })
    expect(r.status).toBe(500)
    expect(aLaBase.some((l) => l.url.pathname.includes('claves_ia'))).toBe(false)
  })
})

describe('interpretar-comida', () => {
  const interpretar = async (cuerpo: unknown = { texto: TEXTO }, signal?: AbortSignal) =>
    leer(await interpretarComida(pedir(cuerpo, { signal }), ENTORNO))

  it('devuelve ids del catálogo y ningún nutriente', async () => {
    montarServidor({
      modelos: [modelo()],
      claves: [await claveDe()],
      proveedor: () => claudeAnota(ANOTADO),
    })
    expect(await interpretar()).toEqual({
      status: 200,
      cuerpo: {
        items: [
          {
            texto: 'dos huevos',
            alimento_id: CATALOGO[1].id,
            porcion_id: CATALOGO[1].porciones[0].id,
            cantidad: 2,
            gramos: null,
          },
        ],
        modelo: 'modelo-de-prueba',
      },
    })
  })

  it('al proveedor le llegan solo el texto y el catálogo común', async () => {
    const { aLaBase, alProveedor } = montarServidor({
      modelos: [modelo()],
      claves: [await claveDe()],
      proveedor: () => claudeAnota(ANOTADO),
    })
    await interpretar()

    const catalogo = aLaBase.find((l) => l.url.pathname.endsWith('/alimentos'))!.url.searchParams
    expect(catalogo.get('dueno')).toBe('is.null')
    expect(catalogo.get('archivado_en')).toBe('is.null')
    expect(aLaBase.map((l) => l.url.pathname.split('/v1/')[1])).toEqual([
      'user',
      'rpc/exigir_escritura',
      'modelos_ia',
      'claves_ia',
      'alimentos',
    ])

    expect(alProveedor).toHaveLength(1)
    const [{ cuerpo, cabeceras }] = alProveedor
    const enviado = JSON.stringify(cuerpo)
    expect(enviado).toContain('mostaza secreta')
    expect(enviado).toContain('2. Huevo, hervido (cocido) | 1 unidad')
    for (const ajeno of [ANA, CATALOGO[1].id, 'pase-de-ana']) expect(enviado).not.toContain(ajeno)
    expect(cabeceras.get('x-api-key')).toBe(CLAVE)
    expect([...cabeceras.values()].join()).not.toContain('pase-de-ana')
  })

  it('con OpenRouter pide que no se guarde lo que se manda', async () => {
    const { alProveedor } = montarServidor({
      modelos: [modelo({ proveedor: 'openrouter', modelo: 'empresa/modelo' })],
      claves: [await claveDe(ANA, 'openrouter')],
      proveedor: () => openrouterAnota(ANOTADO),
    })
    expect((await interpretar()).status).toBe(200)
    expect(alProveedor[0].cuerpo).toMatchObject({
      model: 'empresa/modelo',
      provider: { data_collection: 'deny' },
      max_tokens: MAXIMO_DE_TOKENS,
    })
  })

  it('si el modelo llama varias veces a la herramienta, junta todo', async () => {
    const llamada = (input: unknown) => ({ type: 'tool_use', name: 'anotar_comidas', input })
    const claves = [await claveDe()]
    const contesta = (...llamadas: unknown[]) =>
      montarServidor({
        modelos: [modelo()],
        claves,
        proveedor: () => Response.json({ content: llamadas, stop_reason: 'tool_use' }),
      })
    contesta(llamada(ANOTADO), llamada({ items: [{ fragmento: 'mostaza secreta' }] }))
    expect((await interpretar()).cuerpo.items).toMatchObject([
      { texto: 'dos huevos', alimento_id: CATALOGO[1].id },
      { texto: 'mostaza secreta', alimento_id: null },
    ])
    // Con una que no se entiende faltaría algo sin que nadie se entere.
    contesta(llamada(ANOTADO), llamada({}))
    expect((await interpretar()).cuerpo.code).toBe('RESPUESTA_INVALIDA')
  })

  it('una respuesta cortada por el tope no pasa por completa', async () => {
    const respuesta = (await openrouterAnota(ANOTADO).json()) as { choices: object[] }
    montarServidor({
      modelos: [modelo({ proveedor: 'openrouter', modelo: 'empresa/modelo' })],
      claves: [await claveDe(ANA, 'openrouter')],
      proveedor: () =>
        Response.json({ choices: [{ ...respuesta.choices[0], finish_reason: 'length' }] }),
    })
    expect((await interpretar()).cuerpo.code).toBe('RESPUESTA_INVALIDA')
  })

  it('trae el catálogo entero aunque no entre en una página', async () => {
    const catalogo = Array.from({ length: 1001 }, (_, i) => ({
      ...CATALOGO[2],
      id: `id-${i + 1}`,
      nombre: `Alimento ${i + 1}`,
    }))
    montarServidor({
      catalogo,
      modelos: [modelo()],
      claves: [await claveDe()],
      proveedor: () => claudeAnota({ items: [{ fragmento: 'huevos', alimento: 1001 }] }),
    })
    expect((await interpretar()).cuerpo.items[0].alimento_id).toBe('id-1001')
  })

  it('usa el modelo pedido, si es de la persona', async () => {
    const otro = '44444444-4444-4444-8444-444444444444'
    const deBeto = '55555555-5555-4555-8555-555555555555'
    const { alProveedor } = montarServidor({
      modelos: [
        modelo(),
        modelo({ id: otro, modelo: 'el-otro', predeterminado: false }),
        modelo({ id: deBeto, dueno: BETO }),
      ],
      claves: [await claveDe()],
      proveedor: () => claudeAnota(ANOTADO),
    })
    expect((await interpretar({ texto: TEXTO, modelo_id: otro })).cuerpo.modelo).toBe('el-otro')
    expect((await interpretar({ texto: TEXTO, modelo_id: deBeto })).cuerpo.code).toBe('SIN_MODELO')
    expect((await interpretar({ texto: TEXTO, modelo_id: 'x&dueno=neq.y' })).cuerpo.code).toBe(
      'SIN_MODELO'
    )
    expect(alProveedor).toHaveLength(1)
  })

  it.each([
    ['vacío', '   '],
    ['de 501 caracteres', 'x'.repeat(501)],
    ['que no es texto', 7],
  ])('rechaza un texto %s', async (_caso, texto) => {
    montarServidor()
    expect(await interpretar({ texto })).toMatchObject({
      status: 400,
      cuerpo: { code: 'TEXTO_INVALIDO' },
    })
  })

  it('dice qué falta configurar', async () => {
    montarServidor({ modelos: [modelo({ predeterminado: false })] })
    expect((await interpretar()).cuerpo.code).toBe('SIN_MODELO')
    montarServidor({ modelos: [modelo()] })
    expect((await interpretar()).cuerpo).toMatchObject({
      code: 'SIN_CLAVE',
      error: expect.stringContaining('Claude'),
    })
  })

  it('una clave cifrada para otra persona no se usa', async () => {
    const { alProveedor } = montarServidor({
      modelos: [modelo()],
      claves: [{ ...(await claveDe(BETO)), dueno: ANA }],
    })
    expect((await interpretar()).cuerpo.code).toBe('CLAVE_ILEGIBLE')
    expect(alProveedor).toHaveLength(0)
  })

  it('si el modelo contesta sin la herramienta, es una respuesta inválida', async () => {
    const claves = [await claveDe()]
    for (const contesta of [
      { content: [{ type: 'text', text: 'Comiste huevos' }], stop_reason: 'end_turn' },
      { content: [], stop_reason: 'refusal' },
    ]) {
      montarServidor({
        modelos: [modelo()],
        claves,
        proveedor: () => new Response(JSON.stringify(contesta)),
      })
      expect(await interpretar()).toMatchObject({
        status: 502,
        cuerpo: { code: 'RESPUESTA_INVALIDA' },
      })
    }
  })

  it.each([
    [401, 'auth'],
    [429, 'rate_limit'],
    [500, 'provider_error'],
  ])('un %i del proveedor llega como %s, sin su cuerpo', async (status, code) => {
    montarServidor({
      modelos: [modelo()],
      claves: [await claveDe()],
      proveedor: () => new Response(`${CLAVE} ${TEXTO}`, { status }),
    })
    const { cuerpo } = await interpretar()
    expect(cuerpo.code).toBe(code)
    const visible = JSON.stringify(cuerpo) + logueado()
    expect(visible).not.toContain(CLAVE)
    expect(visible).not.toContain('mostaza')
  })

  /** Un proveedor que no contesta hasta que lo cortan. */
  const colgado = (_: unknown, signal?: AbortSignal | null) =>
    new Promise<Response>((_, rechazar) =>
      signal!.addEventListener('abort', () => rechazar(signal!.reason))
    )

  it('corta si el proveedor tarda demasiado', async () => {
    montarServidor({ modelos: [modelo()], claves: [await claveDe()], proveedor: colgado })
    const original = AbortSignal.timeout.bind(AbortSignal)
    vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) =>
      original(ms === TOPE_DE_LA_IA_MS ? 5 : ms)
    )
    // No es `canceled`: la app no avisa cuando cancela la persona.
    expect(await interpretar()).toMatchObject({ status: 504, cuerpo: { code: 'network' } })
  })

  it('corta la llamada si la persona cancela', async () => {
    const control = new AbortController()
    montarServidor({
      modelos: [modelo()],
      claves: [await claveDe()],
      proveedor: (l, signal) => {
        setTimeout(() => control.abort(), 5)
        return colgado(l, signal)
      },
    })
    expect(await interpretar({ texto: TEXTO }, control.signal)).toMatchObject({
      status: 499,
      cuerpo: { code: 'canceled' },
    })
  })

  it('cancelar con la respuesta a medio llegar también es cancelar', async () => {
    const control = new AbortController()
    montarServidor({
      modelos: [modelo({ proveedor: 'openrouter', modelo: 'empresa/modelo' })],
      claves: [await claveDe(ANA, 'openrouter')],
      proveedor: (_, signal) => {
        setTimeout(() => control.abort(), 5)
        const cuerpo = new ReadableStream({
          start: (c) => signal!.addEventListener('abort', () => c.error(signal!.reason)),
        })
        return new Response(cuerpo)
      },
    })
    expect((await interpretar({ texto: TEXTO }, control.signal)).cuerpo.code).toBe('canceled')
  })
})

describe('probar-modelo-ia', () => {
  const probar = async (id: unknown = ID_MODELO) =>
    leer(await probarModeloIA(pedir({ id }), ENTORNO))
  const DOS_MANZANAS = {
    items: [{ fragmento: 'dos manzanas', alimento: 1, porcion: 1, cantidad: 2 }],
  }

  it('marca el modelo si contesta como hace falta', async () => {
    const { tablas, alProveedor } = montarServidor({
      modelos: [modelo()],
      claves: [await claveDe()],
      proveedor: () => claudeAnota(DOS_MANZANAS),
    })
    expect(await probar()).toEqual({ status: 200, cuerpo: { ok: true } })
    const { probado_en } = tablas.modelos_ia[0]
    expect(Math.abs(Date.now() - Date.parse(String(probado_en)))).toBeLessThan(5_000)
    // Mismo pedido que interpretar: la herramienta y sin datos de la persona.
    expect(alProveedor[0].cuerpo).toMatchObject({ tools: [{ name: 'anotar_comidas' }] })
  })

  it.each([
    ['otro alimento', { items: [{ fragmento: 'dos manzanas', alimento: 2, cantidad: 2 }] }],
    ['nada', { items: [] }],
  ])('si entiende %s, no lo marca', async (_caso, contesta) => {
    const { tablas } = montarServidor({
      modelos: [modelo()],
      claves: [await claveDe()],
      proveedor: () => claudeAnota(contesta),
    })
    expect(await probar()).toMatchObject({ status: 502, cuerpo: { code: 'RESPUESTA_INVALIDA' } })
    expect(tablas.modelos_ia[0]).toMatchObject({ probado_en: null })
  })

  it('no prueba el de otra persona ni un id inválido', async () => {
    montarServidor({ modelos: [modelo({ dueno: BETO })] })
    expect((await probar()).cuerpo.code).toBe('SIN_MODELO')
    expect((await probar('x')).cuerpo.code).toBe('bad_request')
  })
})
