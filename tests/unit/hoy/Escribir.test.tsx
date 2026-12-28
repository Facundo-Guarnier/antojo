import { act, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from '@/components/ui/sonner'
import type { ItemInterpretado } from '@/datos/ia'
import { diaDeHoy } from '@/lib/dia'
import Hoy from '@/paginas/Hoy'
import { datosDeHoy } from '@/stories/hoy/_ejemplos'
import { datosDeIA } from '@/stories/ia/_ejemplos'
import { montar } from '../comidas/_montar'

interface Pedido {
  metodo: string
  url: string
  cuerpo: any // eslint-disable-line @typescript-eslint/no-explicit-any
  signal: AbortSignal | null | undefined
}
const { pedir } = vi.hoisted(() => ({
  pedir: vi.fn<(p: Pedido) => Response | Promise<Response> | undefined>(),
}))
vi.mock('@/lib/supabase', async () => {
  const { createClient } = await import('@supabase/supabase-js')
  return {
    supabase: createClient('http://base.prueba', 'clave', {
      db: { schema: 'antojo' },
      auth: { persistSession: false },
      global: {
        fetch: async (url, o) =>
          (await pedir({
            metodo: o?.method ?? 'GET',
            url: String(url),
            cuerpo: o?.body ? JSON.parse(String(o.body)) : undefined,
            signal: o?.signal,
          })) ?? Response.json([]),
      },
    }),
  }
})

const TEXTO = 'Dos huevos duros, arroz y torta'
const item = (texto: string, cambios: Partial<ItemInterpretado> = {}) => ({
  texto,
  alimento_id: null,
  porcion_id: null,
  cantidad: 1,
  gramos: null,
  ...cambios,
})
const HUEVOS = item('dos huevos duros', {
  alimento_id: 'huevo',
  porcion_id: 'huevo-0',
  cantidad: 2,
})
const ARROZ = item('200 g de arroz', { alimento_id: 'arroz-cocido', gramos: 200 })
const TORTA = item('torta')

const a = (parte: string) => pedir.mock.calls.map(([p]) => p).filter((p) => p.url.includes(parte))
const contestar = (respuesta: () => Response | Promise<Response>) =>
  pedir.mockImplementation(({ url, cuerpo }) => {
    if (url.includes('interpretar-comida')) return respuesta()
    if (url.includes('registrar_comida'))
      return Response.json({ id: cuerpo.p.id, dia: diaDeHoy(), repetido: false })
    return undefined
  })
const entendio = (...items: object[]) =>
  contestar(() => Response.json({ items, modelo: 'gemini-3.8-flash' }))

beforeEach(() => {
  pedir.mockReset()
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.scrollIntoView ??= () => {}
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
})
afterEach(() => {
  toast.dismiss()
  vi.unstubAllGlobals()
})

async function abrir({ ia = datosDeIA(), ocultar = false } = {}) {
  const vista = montar(
    [
      { path: '/', element: <Hoy /> },
      { path: '/ajustes/ia', element: <p>pantalla de IA</p> },
    ],
    '/',
    [...datosDeHoy(diaDeHoy(), { ocultar }), ...ia]
  )
  // Lo sembrado vale: que montar la pantalla no lo vuelva a pedir.
  vista.consultas.setDefaultOptions({ queries: { retry: false, staleTime: Infinity } })
  const { usuario } = vista
  await usuario.click(screen.getAllByRole('button', { name: 'Registrar' })[0])
  const hoja = within(await screen.findByRole('dialog'))
  await usuario.click(hoja.getByRole('tab', { name: 'Escribir' }))
  return { ...vista, hoja }
}
type Vista = Awaited<ReturnType<typeof abrir>>
async function escribir({ usuario, hoja }: Vista, texto = TEXTO) {
  await usuario.type(hoja.getByLabelText('Qué comiste'), texto)
  await usuario.click(hoja.getByRole('button', { name: 'Interpretar' }))
}
const registrar = ({ usuario, hoja }: Vista) =>
  usuario.click(hoja.getByRole('button', { name: 'Registrar' }))

describe('sin configurar', () => {
  it('lo explica y lleva a Ajustes', async () => {
    const { usuario, hoja, router } = await abrir({ ia: datosDeIA([], []) })
    expect(hoja.getByText(/Cargá tu clave de un proveedor y un modelo/)).toBeVisible()
    expect(hoja.queryByLabelText('Qué comiste')).toBeNull()
    await usuario.click(hoja.getByRole('button', { name: 'Configurar en Ajustes' }))
    expect(await screen.findByText('pantalla de IA')).toBeVisible()
    expect(router.state.location.pathname).toBe('/ajustes/ia')
  })

  it('las otras formas de registrar siguen andando', async () => {
    const { usuario, hoja } = await abrir({ ia: datosDeIA([], []) })
    entendio()
    await usuario.click(hoja.getByRole('tab', { name: 'Lo de siempre' }))
    await usuario.click(hoja.getByRole('button', { name: /^Tostada con palta/ }))
    await waitFor(() => expect(a('registrar_comida')).toHaveLength(1))
  })
})

describe('interpretar', () => {
  it('manda solo el texto, al modelo que se muestra, y muestra lo entendido, sin registrar nada', async () => {
    entendio(HUEVOS, ARROZ)
    const vista = await abrir()
    await escribir(vista)
    const { hoja } = vista
    expect(await hoja.findByRole('heading', { name: 'Esto entendimos' })).toHaveFocus()
    expect(a('interpretar-comida').map((p) => p.cuerpo)).toEqual([
      { texto: TEXTO, modelo_id: 'm-gemini' },
    ])
    expect(hoja.getByText('De «dos huevos duros»')).toBeVisible()
    expect(hoja.getByLabelText('Cantidad de Huevo duro')).toHaveValue('2')
    expect(hoja.getByLabelText('Cantidad de Arroz blanco, cocido')).toHaveValue('200')
    expect(a('registrar_comida')).toEqual([])
    // Ni lo que se escribió ni lo entendido pasan por la caché.
    const cache = vista.consultas
    expect(
      JSON.stringify([
        cache
          .getQueryCache()
          .getAll()
          .map((c) => c.state),
        cache
          .getMutationCache()
          .getAll()
          .map((m) => m.state),
      ])
    ).not.toContain('dos huevos')
  })

  it('ningún nutriente sale de la respuesta: valen los de la tabla', async () => {
    entendio({ ...HUEVOS, kcal: 98765, proteinas_g: 54321, nombre: 'Nombre inventado por la IA' })
    const vista = await abrir()
    await escribir(vista)
    // 2 unidades de 50 g, a 150 kcal cada 100 g.
    expect(await vista.hoja.findByText(/En total, 150 kcal/)).toBeVisible()
    expect(document.body.innerHTML).not.toMatch(/98\.?765|54\.?321|inventado por la IA/)
    await registrar(vista)
    await waitFor(() => expect(a('registrar_comida')).toHaveLength(1))
    expect(a('registrar_comida')[0].cuerpo.p.items).toEqual([
      { alimento_id: 'huevo', gramos: 100, cantidad: 2, porcion_nombre: 'unidad' },
    ])
  })

  it('con los números ocultos no aparece ninguna caloría', async () => {
    entendio(HUEVOS)
    const vista = await abrir({ ocultar: true })
    await escribir(vista)
    expect(await vista.hoja.findByText('De «dos huevos duros»')).toBeVisible()
    expect(document.body.innerHTML).not.toMatch(/kcal|calor[ií]a/i)
  })

  it('si falla, dice por qué, conserva el texto y se puede reintentar', async () => {
    contestar(() =>
      Response.json(
        { error: 'El proveedor está ocupado. Probá en un rato.', code: 'rate_limit' },
        { status: 429 }
      )
    )
    const vista = await abrir()
    await escribir(vista)
    expect(await vista.hoja.findByText(/El proveedor está ocupado/)).toBeVisible()
    expect(vista.hoja.getByLabelText('Qué comiste')).toHaveValue(TEXTO)
    expect(vista.hoja.queryByRole('button', { name: 'Ir a Ajustes' })).toBeNull()
    entendio(HUEVOS)
    await vista.usuario.click(vista.hoja.getByRole('button', { name: 'Interpretar' }))
    expect(await vista.hoja.findByText('De «dos huevos duros»')).toBeVisible()
  })

  describe('ir a Ajustes por una clave que no sirve', () => {
    beforeEach(() => {
      contestar(() =>
        Response.json({ error: 'El proveedor rechazó tu clave.', code: 'auth' }, { status: 401 })
      )
    })
    const irAAjustes = async ({ usuario, hoja }: Vista) =>
      usuario.click(await hoja.findByRole('button', { name: 'Ir a Ajustes' }))
    const volver = async ({ router, usuario }: Vista) => {
      await act(() => router.navigate('/'))
      await usuario.click((await screen.findAllByRole('button', { name: 'Registrar' }))[0])
      return within(await screen.findByRole('dialog'))
    }

    it('no pierde el texto, que al volver está en «Escribir»', async () => {
      const vista = await abrir()
      await escribir(vista)
      await irAAjustes(vista)
      expect(await screen.findByText('pantalla de IA')).toBeVisible()
      expect(screen.queryByRole('alertdialog')).toBeNull()
      expect(
        JSON.stringify([{ ...localStorage }, { ...sessionStorage }, history.state])
      ).not.toContain(TEXTO)
      expect(JSON.stringify(vista.router.state.location)).not.toContain(TEXTO)

      const hoja = await volver(vista)
      expect(hoja.getByLabelText('Qué comiste')).toHaveValue(TEXTO)
      // Si ahora se descarta, no vuelve.
      await vista.usuario.keyboard('{Escape}')
      await vista.usuario.click(await screen.findByRole('button', { name: 'Salir sin registrar' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      const otra = await volver(vista)
      expect(otra.getByRole('tab', { name: 'Lo de siempre' })).toHaveAttribute(
        'aria-selected',
        'true'
      )
      await vista.usuario.click(otra.getByRole('tab', { name: 'Escribir' }))
      expect(otra.getByLabelText('Qué comiste')).toHaveValue('')
    })

    it('después de registrar no queda', async () => {
      const vista = await abrir()
      await escribir(vista)
      await irAAjustes(vista)
      await screen.findByText('pantalla de IA')
      const hoja = await volver(vista)
      entendio(HUEVOS)
      await vista.usuario.click(hoja.getByRole('button', { name: 'Interpretar' }))
      await vista.usuario.click(await hoja.findByRole('button', { name: 'Registrar' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      const otra = await volver(vista)
      await vista.usuario.click(otra.getByRole('tab', { name: 'Escribir' }))
      expect(otra.getByLabelText('Qué comiste')).toHaveValue('')
    })

    it('si hay otra cosa cargada, avisa que eso sí se pierde', async () => {
      const vista = await abrir()
      const { usuario, hoja } = vista
      await usuario.click(hoja.getByRole('tab', { name: 'A ojo' }))
      await usuario.type(hoja.getByLabelText('Qué comiste'), 'Torta')
      await usuario.click(hoja.getByRole('tab', { name: 'Escribir' }))
      await escribir(vista)
      await irAAjustes(vista)
      expect(await screen.findByRole('alertdialog')).toHaveTextContent(
        /menos el texto que escribiste/
      )
      await usuario.click(screen.getByRole('button', { name: 'Seguir cargando' }))
      expect(hoja.getByLabelText('Qué comiste')).toHaveValue(TEXTO)
      expect(vista.router.state.location.pathname).toBe('/')
    })
  })

  it.each([
    ['sin conexión', () => Promise.reject(new TypeError('Failed to fetch')), /No pudimos conectar/],
    ['algo que no es de la función', () => new Response('<html>', { status: 502 }), /Algo falló/],
    [
      'una cantidad que no es un número',
      () => Response.json({ items: [{ ...HUEVOS, cantidad: 'dos' }], modelo: 'm' }),
      /llegó incompleta/,
    ],
  ])('%s: lo dice y conserva el texto', async (_, respuesta, mensaje) => {
    contestar(respuesta)
    const vista = await abrir()
    await escribir(vista)
    expect(await vista.hoja.findByText(mensaje)).toBeVisible()
    expect(vista.hoja.getByLabelText('Qué comiste')).toHaveValue(TEXTO)
  })

  it('cancelar corta el pedido, conserva el texto y descarta lo que llegue tarde', async () => {
    let responder = (_: Response) => {}
    contestar(() => new Promise((r) => (responder = r)))
    const vista = await abrir()
    await escribir(vista)
    const { usuario, hoja } = vista
    await usuario.click(await hoja.findByRole('button', { name: 'Cancelar' }))
    expect(a('interpretar-comida')[0].signal?.aborted).toBe(true)
    const campo = hoja.getByLabelText('Qué comiste')
    expect(campo).toHaveFocus()
    responder(Response.json({ items: [HUEVOS], modelo: 'm' }))
    await new Promise((r) => setTimeout(r, 20))
    expect(hoja.queryByText('Esto entendimos')).toBeNull()
    expect(hoja.queryByRole('alert')).toBeNull()
    expect(campo).toHaveValue(TEXTO)
    entendio(HUEVOS)
    await usuario.click(hoja.getByRole('button', { name: 'Interpretar' }))
    expect(await hoja.findByText('Esto entendimos')).toBeVisible()
  })

  it('cerrar la hoja corta el pedido', async () => {
    contestar(() => new Promise(() => {}))
    const vista = await abrir()
    await escribir(vista)
    await vista.usuario.keyboard('{Escape}')
    await vista.usuario.click(await screen.findByRole('button', { name: 'Salir sin registrar' }))
    await waitFor(() => expect(a('interpretar-comida')[0].signal?.aborted).toBe(true))
  })

  it('un doble toque interpreta una sola vez', async () => {
    contestar(() => new Promise(() => {}))
    const vista = await abrir()
    await vista.usuario.type(vista.hoja.getByLabelText('Qué comiste'), TEXTO)
    await vista.usuario.dblClick(vista.hoja.getByRole('button', { name: 'Interpretar' }))
    expect(a('interpretar-comida')).toHaveLength(1)
  })

  it('sin texto, o con más de 500 letras, no sale nada', async () => {
    const vista = await abrir()
    const { usuario, hoja } = vista
    await usuario.click(hoja.getByRole('button', { name: 'Interpretar' }))
    const campo = hoja.getByLabelText('Qué comiste')
    expect(campo).toHaveAccessibleDescription('Escribí qué comiste.')
    await usuario.click(campo)
    await usuario.paste('a'.repeat(501))
    await usuario.click(hoja.getByRole('button', { name: 'Interpretar' }))
    expect(campo).toHaveAccessibleDescription(/hasta 500 letras y hay 501/)
    expect(a('interpretar-comida')).toEqual([])
  })

  it('cuando llega al tope avisa que puede faltar algo', async () => {
    entendio(...Array.from({ length: 20 }, () => HUEVOS))
    const vista = await abrir()
    await escribir(vista)
    expect(await vista.hoja.findByText(/Entran hasta 20/)).toBeVisible()
    entendio(HUEVOS)
    await vista.usuario.click(vista.hoja.getByRole('button', { name: 'Cambiar el texto' }))
    await vista.usuario.click(vista.hoja.getByRole('button', { name: 'Interpretar' }))
    expect(await vista.hoja.findByText('Esto entendimos')).toBeVisible()
    expect(vista.hoja.queryByText(/Entran hasta 20/)).toBeNull()
  })

  it('si no encontró ninguna comida lo dice, y el texto sigue', async () => {
    entendio()
    const vista = await abrir()
    await escribir(vista)
    expect(await vista.hoja.findByText(/No encontramos ninguna comida/)).toBeVisible()
    expect(vista.hoja.getByLabelText('Qué comiste')).toHaveValue(TEXTO)
  })
})

describe('corregir antes de registrar', () => {
  it('lo que no se encontró no se registra callado: hay que buscarlo o quitarlo', async () => {
    entendio(HUEVOS, TORTA)
    const vista = await abrir()
    await escribir(vista)
    const { usuario, hoja } = vista
    expect(await hoja.findByText('No encontramos «torta»')).toBeVisible()
    await registrar(vista)
    expect(hoja.getByText('Falta resolver «torta»: buscalo o quitalo.')).toBeVisible()
    expect(a('registrar_comida')).toEqual([])

    await usuario.click(hoja.getByRole('button', { name: 'Buscar «torta»' }))
    const buscador = hoja.getByRole('searchbox', { name: /Buscar un alimento/ })
    expect(buscador).toHaveFocus()
    expect(buscador).toHaveValue('torta')
    await usuario.clear(buscador)
    await usuario.type(buscador, 'azucar')
    await usuario.click(hoja.getByRole('button', { name: /^Azúcar/ }))
    expect(hoja.getByRole('listitem', { name: 'Azúcar' })).toHaveFocus()
    expect(hoja.getByText(/No quedó claro cuánto/)).toBeVisible()
    await registrar(vista)
    await waitFor(() => expect(a('registrar_comida')).toHaveLength(1))
    expect(a('registrar_comida')[0].cuerpo.p.items).toMatchObject([
      { alimento_id: 'huevo' },
      { alimento_id: 'azucar', cantidad: 1, porcion_nombre: 'cucharadita' },
    ])
  })

  it('un alimento que no está en la lista de la app cuenta como no encontrado', async () => {
    entendio(item('algo raro', { alimento_id: 'no-existe' }))
    const vista = await abrir()
    await escribir(vista)
    expect(await vista.hoja.findByText('No encontramos «algo raro»')).toBeVisible()
  })

  it('se cambian la cantidad, la medida y el alimento, se quita y se agrega', async () => {
    entendio(HUEVOS, ARROZ, TORTA)
    const vista = await abrir()
    await escribir(vista)
    const { usuario, hoja } = vista
    await usuario.click(await hoja.findByRole('button', { name: 'Más Huevo duro' }))
    await usuario.click(hoja.getByRole('button', { name: 'Quitar «torta»' }))
    expect(hoja.getByRole('listitem', { name: 'Arroz blanco, cocido' })).toHaveFocus()

    // De cocido a crudo: siguen siendo los 200 g que se escribieron.
    await usuario.click(
      hoja.getByRole('button', { name: 'Cambiar Arroz blanco, cocido por otro alimento' })
    )
    await usuario.type(hoja.getByRole('searchbox'), 'arroz crudo')
    await usuario.click(hoja.getByRole('button', { name: /^Arroz blanco, crudo/ }))
    expect(hoja.getByLabelText('Cantidad de Arroz blanco, crudo')).toHaveValue('200')

    await usuario.click(hoja.getByRole('button', { name: 'Agregar otro alimento' }))
    await usuario.type(hoja.getByRole('searchbox'), 'bife')
    await usuario.click(hoja.getByRole('button', { name: /^Carne vacuna/ }))
    await registrar(vista)
    await waitFor(() => expect(a('registrar_comida')).toHaveLength(1))
    expect(a('registrar_comida')[0].cuerpo.p).toMatchObject({
      tipo: 'detallado',
      items: [
        { alimento_id: 'huevo', cantidad: 2.5, gramos: 125 },
        { alimento_id: 'arroz-crudo', gramos: 200, porcion_nombre: null },
        { alimento_id: 'carne', gramos: 110 },
      ],
    })
    // Lo que se escribió no se guarda.
    expect(JSON.stringify(a('registrar_comida')[0].cuerpo)).not.toMatch(/torta|huevos duros/)
  })

  it('un doble toque registra una sola vez', async () => {
    entendio(HUEVOS)
    const vista = await abrir()
    await escribir(vista)
    await vista.usuario.dblClick(await vista.hoja.findByRole('button', { name: 'Registrar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(a('registrar_comida')).toHaveLength(1)
  })

  it('cambiar de pestaña o volver al texto no pierde lo corregido', async () => {
    entendio(HUEVOS)
    const vista = await abrir()
    await escribir(vista)
    const { usuario, hoja } = vista
    await usuario.click(await hoja.findByRole('button', { name: 'Más Huevo duro' }))
    await usuario.click(hoja.getByRole('tab', { name: 'A ojo' }))
    await usuario.click(hoja.getByRole('tab', { name: 'Escribir' }))
    // El foco es de la pestaña que se tocó.
    expect(hoja.getByRole('tab', { name: 'Escribir' })).toHaveFocus()
    await usuario.click(hoja.getByRole('button', { name: 'Cambiar el texto' }))
    expect(hoja.getByLabelText('Qué comiste')).toHaveValue(TEXTO)
    expect(hoja.getByLabelText('Qué comiste')).toHaveFocus()
    await usuario.click(hoja.getByRole('button', { name: 'Volver a lo entendido' }))
    expect(hoja.getByLabelText('Cantidad de Huevo duro')).toHaveValue('2,5')
  })
})
