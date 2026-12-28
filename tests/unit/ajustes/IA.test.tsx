import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import type { ModeloIA } from '@/datos/ia'
import Ajustes from '@/paginas/Ajustes'
import PaginaDeIA from '@/paginas/ajustes/ia/PaginaDeIA'
import { CLAVES_IA, datosDeIA, MODELOS_IA } from '@/stories/ia/_ejemplos'
import { CON_NUMEROS, montar } from '../comidas/_montar'

interface Pedido {
  metodo: string
  url: string
  cuerpo: unknown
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
          })) ?? Response.json([]),
      },
    }),
  }
})

/** De mentira, y partida para que ningún escáner la tome por una. */
const CLAVE = ['clave', 'inventada', 'que', 'no', 'existe', '9876'].join('-')
const PANTALLAS = [
  { path: '/ajustes', element: <Ajustes /> },
  { path: '/ajustes/ia', element: <PaginaDeIA /> },
]
const abrir = (datos = datosDeIA(), ruta = '/ajustes/ia') =>
  montar(PANTALLAS, ruta, [CON_NUMEROS, ...datos])
const boton = (name: string | RegExp) => screen.getByRole('button', { name })
const a = (parte: string) =>
  pedir.mock.calls.map(([p]) => p).filter((p) => p.metodo !== 'GET' && p.url.includes(parte))
const errorDeFuncion = (code: string, error: string, status = 400) =>
  Response.json({ error, code }, { status })

let claves: unknown[]
let modelos: ModeloIA[]
beforeEach(() => {
  // jsdom no los trae, y los usa Radix.
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.scrollIntoView ??= () => {}
  claves = CLAVES_IA
  modelos = MODELOS_IA
  pedir.mockReset()
  pedir.mockImplementation(({ metodo, url }) => {
    if (metodo === 'GET' && url.includes('/claves_ia?')) return Response.json(claves)
    if (metodo === 'GET' && url.includes('/modelos_ia?')) return Response.json(modelos)
    if (metodo === 'DELETE') return Response.json([{ id: 'x', proveedor: 'gemini' }])
    if (url.includes('guardar-clave-ia'))
      return Response.json({ proveedor: 'claude', pista: '9876' })
    if (url.includes('probar-modelo-ia')) return Response.json({ ok: true })
    return undefined
  })
})

// ── Claves ───────────────────────────────────────────────────────────────────

it('después de guardarla, la clave no queda en la caché, en el DOM, en el navegador ni en la consola', async () => {
  const consola = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) =>
    vi.spyOn(console, m).mockImplementation(() => {})
  )
  const { usuario, consultas } = abrir()
  await usuario.click(boton('Cargar la clave de Claude'))
  const campo = await screen.findByLabelText('Clave')
  expect(campo).toHaveAttribute('type', 'password')
  await usuario.type(campo, CLAVE)
  claves = [
    ...CLAVES_IA,
    { proveedor: 'claude', pista: '9876', updated_at: '2026-03-10T12:00:00Z' },
  ]
  await usuario.click(boton('Guardar clave'))
  expect(await screen.findByText('Termina en 9876')).toBeVisible()
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

  expect(a('guardar-clave-ia').map((p) => p.cuerpo)).toEqual([
    { proveedor: 'claude', clave: CLAVE },
  ])
  const enLaCache = JSON.stringify([
    consultas
      .getQueryCache()
      .getAll()
      .map((c) => [c.queryKey, c.state]),
    consultas
      .getMutationCache()
      .getAll()
      .map((m) => m.state),
  ])
  expect(enLaCache).toContain('9876')
  expect(enLaCache).not.toContain(CLAVE)
  const valores = [...document.querySelectorAll('input')].map((i) => i.value)
  expect(document.documentElement.outerHTML + valores.join()).not.toContain(CLAVE)
  expect(JSON.stringify([{ ...localStorage }, { ...sessionStorage }])).not.toContain(CLAVE)
  expect(JSON.stringify(consola.map((c) => c.mock.calls))).not.toContain(CLAVE)
  // El foco vuelve al botón, que ahora reemplaza.
  await waitFor(() => expect(boton('Reemplazar la clave de Claude')).toHaveFocus())
  consola.forEach((c) => c.mockRestore())
})

it('la lista de claves no pide la columna cifrada', async () => {
  abrir([])
  expect(await screen.findByText('Termina en 1234')).toBeVisible()
  const [{ url }] = pedir.mock.calls.map(([p]) => p).filter((p) => p.url.includes('/claves_ia?'))
  expect(new URL(url).searchParams.get('select')).toBe('proveedor,pista,updated_at')
})

it('si no se pudo guardar la clave, dice por qué y se puede reintentar; tampoco queda en la caché', async () => {
  pedir.mockImplementation(({ url }) =>
    url.includes('guardar-clave-ia')
      ? errorDeFuncion('SIN_ACCESO', 'Tu cuenta no tiene acceso.', 403)
      : undefined
  )
  const { usuario, consultas } = abrir()
  await usuario.click(boton('Reemplazar la clave de Gemini'))
  await usuario.type(await screen.findByLabelText('Clave'), `${CLAVE}{Enter}`)
  expect(await screen.findByText('Tu cuenta no tiene acceso.')).toBeVisible()
  expect(screen.getByLabelText('Clave')).toHaveValue(CLAVE)
  expect(
    JSON.stringify(
      consultas
        .getMutationCache()
        .getAll()
        .map((m) => m.state)
    )
  ).not.toContain(CLAVE)
})

it('una clave con un espacio en el medio no se manda', async () => {
  const { usuario } = abrir()
  await usuario.click(boton('Cargar la clave de Grok'))
  await usuario.type(await screen.findByLabelText('Clave'), 'dos palabras largas{Enter}')
  expect(screen.getByLabelText('Clave')).toHaveAccessibleDescription(/copiala de nuevo/)
  expect(a('guardar-clave-ia')).toEqual([])
})

it('un doble toque guarda la clave una sola vez', async () => {
  let responder = (_: Response) => {}
  pedir.mockImplementation(({ url }) =>
    url.includes('guardar-clave-ia') ? new Promise((r) => (responder = r)) : undefined
  )
  const { usuario } = abrir()
  await usuario.click(boton('Cargar la clave de Claude'))
  await usuario.type(await screen.findByLabelText('Clave'), CLAVE)
  await usuario.dblClick(boton('Guardar clave'))
  await usuario.keyboard('{Escape}')
  // Mientras guarda no se cierra.
  expect(screen.getByRole('dialog')).toBeVisible()
  expect(a('guardar-clave-ia')).toHaveLength(1)
  responder(Response.json({ proveedor: 'claude', pista: '9876' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})

it('borrar una clave pide confirmación y borra solo la de ese proveedor', async () => {
  const { usuario } = abrir()
  await usuario.click(boton('Borrar la clave de Gemini'))
  expect(await screen.findByRole('alertdialog')).toHaveTextContent('En Gemini sigue existiendo')
  expect(a('claves_ia')).toEqual([])
  await usuario.click(boton('Borrar'))
  await waitFor(() => expect(a('claves_ia')).toHaveLength(1))
  expect(a('claves_ia')[0]).toMatchObject({ metodo: 'DELETE' })
  expect(new URL(a('claves_ia')[0].url).searchParams.get('proveedor')).toBe('eq.gemini')
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Tus claves' })).toHaveFocus())
})

// ── Modelos ──────────────────────────────────────────────────────────────────

it('el primer modelo que se agrega queda elegido', async () => {
  const { usuario } = abrir(datosDeIA(CLAVES_IA, []))
  await usuario.click(boton('Agregar modelo'))
  await usuario.type(await screen.findByLabelText('Id del modelo'), 'models/gemini-inventado')
  // Arranca en el primer proveedor con clave.
  expect(screen.getByRole('combobox', { name: 'Proveedor' })).toHaveTextContent('OpenRouter')
  await usuario.click(screen.getByRole('combobox', { name: 'Proveedor' }))
  await usuario.click(await screen.findByRole('option', { name: 'Gemini' }))
  await usuario.click(boton('Agregar'))
  await waitFor(() => expect(a('elegir_modelo_ia')).toHaveLength(1))
  const [alta] = a('/modelos_ia')
  expect(alta.cuerpo).toMatchObject({
    proveedor: 'gemini',
    modelo: 'gemini-inventado',
    nombre: null,
  })
  expect(a('elegir_modelo_ia')[0].cuerpo).toEqual({ p_id: (alta.cuerpo as { id: string }).id })
  await waitFor(() => expect(boton('Agregar modelo')).toHaveFocus())
})

it.each([
  ['sin barra en OpenRouter', 'gemini-inventado', /lleva una barra/],
  ['repetido', MODELOS_IA[1].modelo, /ya está en tu lista/],
  ['vacío', ' ', /Poné el id/],
])('un id %s no se guarda y lo dice en el campo', async (_, id, mensaje) => {
  const { usuario } = abrir()
  await usuario.click(boton('Agregar modelo'))
  await usuario.type(await screen.findByLabelText('Id del modelo'), `${id}{Enter}`)
  expect(screen.getByLabelText('Id del modelo')).toHaveAccessibleDescription(mensaje)
  expect(screen.getByLabelText('Id del modelo')).toHaveFocus()
  expect(a('/modelos_ia')).toEqual([])
})

it('elegir otro modelo se ve al instante, y si falla vuelve al anterior', async () => {
  pedir.mockImplementation(({ url }) =>
    url.includes('elegir_modelo_ia')
      ? Response.json({ code: 'XX000', message: 'x' }, { status: 500 })
      : url.includes('/modelos_ia?')
        ? Response.json(modelos)
        : Response.json(claves)
  )
  const { usuario } = abrir()
  await usuario.click(screen.getByRole('radio', { name: /claude-sonnet/ }))
  expect(await screen.findByText('No se pudo cambiar el modelo.')).toBeInTheDocument()
  expect(a('elegir_modelo_ia')[0].cuerpo).toEqual({ p_id: 'm-claude' })
  expect(screen.getByRole('radio', { name: /El de siempre/ })).toBeChecked()
})

it('probar un modelo dice si anda y, si no, por qué; un doble toque prueba una vez', async () => {
  let responder = (_: Response) => {}
  pedir.mockImplementation(({ url }) =>
    url.includes('probar-modelo-ia')
      ? new Promise((r) => (responder = r))
      : Response.json(url.includes('/modelos_ia?') ? modelos : claves)
  )
  const { usuario } = abrir()
  await usuario.dblClick(boton('Probar El de siempre'))
  expect(await screen.findByText('Probando…')).toBeVisible()
  responder(Response.json({ ok: true }))
  expect(await screen.findByText('Funciona.')).toBeVisible()
  expect(a('probar-modelo-ia').map((p) => p.cuerpo)).toEqual([{ id: 'm-gemini' }])

  pedir.mockImplementation(({ url }) =>
    url.includes('probar-modelo-ia')
      ? errorDeFuncion('model_not_found', 'El proveedor no conoce ese modelo.', 404)
      : Response.json(url.includes('/modelos_ia?') ? modelos : claves)
  )
  await usuario.click(boton(/^Probar empresa-inventada/))
  expect(await screen.findByText('El proveedor no conoce ese modelo.')).toBeVisible()
})

it('al reemplazar la clave se borra el resultado de la prueba anterior', async () => {
  const { usuario } = abrir()
  await usuario.click(boton('Probar El de siempre'))
  expect(await screen.findByText('Funciona.')).toBeVisible()
  await usuario.click(boton('Reemplazar la clave de Gemini'))
  await usuario.type(await screen.findByLabelText('Clave'), CLAVE)
  // Termina igual que la anterior: lo que cambia es cuándo se guardó.
  claves = CLAVES_IA.map((c) =>
    c.proveedor === 'gemini' ? { ...c, updated_at: '2026-04-01T12:00:00Z' } : c
  )
  await usuario.click(boton('Guardar clave'))
  await waitFor(() => expect(screen.queryByText('Funciona.')).toBeNull())
  expect(screen.getByRole('radio', { name: /El de siempre/ })).toBeChecked()
})

it('un modelo sin la clave de su proveedor lo dice y no se puede probar', () => {
  abrir()
  expect(screen.getByText('Falta tu clave de Claude.')).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Probar claude-sonnet-5-6' })).toBeNull()
})

// ── Estados ──────────────────────────────────────────────────────────────────

it('un error al traer la configuración se ve como error, no como «sin clave»', async () => {
  pedir.mockImplementation(({ url }) =>
    url.includes('/claves_ia?')
      ? Response.json({ code: '42501', message: 'x' }, { status: 403 })
      : undefined
  )
  abrir([])
  expect(await screen.findByText('No pudimos traer tus claves y modelos')).toBeVisible()
  expect(screen.queryByText('Sin clave')).toBeNull()
})

it('en Ajustes se ve qué se usa y, sin configurar, qué falta', async () => {
  abrir(datosDeIA(), '/ajustes')
  const seccion = screen.getByRole('region', { name: 'IA para cargar comidas' })
  expect(seccion).toHaveTextContent('Usa El de siempre, de Gemini.')
  expect(within(seccion).getByRole('link')).toHaveAttribute('href', '/ajustes/ia')
})

it('en Ajustes, un modelo elegido sin su clave no figura como listo', () => {
  abrir(datosDeIA([CLAVES_IA[1]]), '/ajustes')
  expect(screen.getByRole('region', { name: 'IA para cargar comidas' })).toHaveTextContent(
    'Sin configurar. Cargá tu clave de Gemini'
  )
})

it('la exportación lleva los modelos y qué proveedores tienen clave, sin la clave', async () => {
  let bajado = ''
  const original = Object.getOwnPropertyDescriptor(URL, 'createObjectURL')
  URL.createObjectURL = (b) => {
    void (b as Blob).text().then((t) => (bajado = t))
    return 'blob:x'
  }
  URL.revokeObjectURL ??= () => {}
  const descargar = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  const { usuario } = abrir(datosDeIA(), '/ajustes')
  await usuario.click(boton('Exportar mis datos'))
  await waitFor(() => expect(bajado).not.toBe(''))
  expect(JSON.parse(bajado).modelos_ia).toHaveLength(MODELOS_IA.length)
  const pedidas = pedir.mock.calls
    .map(([p]) => new URL(p.url))
    .filter((u) => u.pathname.endsWith('/claves_ia'))
    .map((u) => u.searchParams.get('select'))
  expect(pedidas).toContain('proveedor,created_at,updated_at')
  expect(pedidas.join()).not.toMatch(/cifrada|\*/)
  descargar.mockRestore()
  if (original) Object.defineProperty(URL, 'createObjectURL', original)
})

it('al cargar la clave de Grok avisa que xAI guarda una copia, y en los demás no', async () => {
  const { usuario } = abrir()
  await usuario.click(boton('Cargar la clave de Grok'))
  expect(await screen.findByRole('dialog')).toHaveTextContent('guarda una copia')
  await usuario.click(boton('Cancelar'))
  await usuario.click(boton('Cargar la clave de Claude'))
  expect(await screen.findByRole('dialog')).not.toHaveTextContent('guarda una copia')
})
