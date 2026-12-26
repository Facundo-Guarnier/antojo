import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { toast } from '@/components/ui/sonner'
import { claves } from '@/datos/claves'
import Comidas from '@/paginas/Comidas'
import PaginaDeAlimento from '@/paginas/comidas/alimentos/PaginaDeAlimento'
import PaginaEditarAlimento from '@/paginas/comidas/alimentos/PaginaEditarAlimento'
import PaginaDeComida from '@/paginas/comidas/habituales/PaginaDeComida'
import {
  ALIMENTO_ARCHIVADO,
  ALIMENTOS,
  COMIDA_ARCHIVADA,
  COMIDAS,
} from '@/stories/paginas/_comidasDeEjemplo'
import { CON_NUMEROS, montar } from './_montar'

interface Pedido {
  metodo: string
  url: string
  cuerpo: unknown
}
const { pedir } = vi.hoisted(() => ({ pedir: vi.fn<(p: Pedido) => Response | undefined>() }))
vi.mock('@/lib/supabase', async () => {
  const { createClient } = await import('@supabase/supabase-js')
  return {
    supabase: createClient('http://base.prueba', 'clave', {
      db: { schema: 'antojo' },
      auth: { persistSession: false },
      global: {
        fetch: async (url, o) =>
          responder({
            metodo: o?.method ?? 'GET',
            url: String(url),
            cuerpo: o?.body ? JSON.parse(String(o.body)) : undefined,
          }),
      },
    }),
  }
})

const PANTALLAS = [
  { path: '/comidas', element: <Comidas /> },
  { path: '/comidas/nueva', element: <PaginaDeComida /> },
  { path: '/comidas/:id', element: <PaginaDeComida /> },
  { path: '/comidas/alimentos/nuevo', element: <PaginaEditarAlimento /> },
  { path: '/comidas/alimentos/:id', element: <PaginaDeAlimento /> },
  { path: '/comidas/alimentos/:id/editar', element: <PaginaEditarAlimento /> },
]
const TODO: Parameters<typeof montar>[2] = [
  CON_NUMEROS,
  [claves.comidas('u1'), COMIDAS],
  [claves.alimentos('u1'), ALIMENTOS],
]
const abrir = (ruta: string, datos = TODO) => montar(PANTALLAS, ruta, datos)
const boton = (name: string | RegExp) => screen.getByRole('button', { name })
const campo = (name: string | RegExp) => screen.getByRole('textbox', { name })
const campos = () => screen.queryAllByRole('textbox')
const pedidos = (metodo: string) =>
  pedir.mock.calls.map(([p]) => p).filter((p) => p.metodo === metodo)

/** Lo que cada test no contesta: las listas de siempre, y las escrituras salen bien. */
function responder(p: Pedido): Response {
  const propia = pedir(p)
  if (propia) return propia
  if (p.metodo === 'GET') {
    const archivados = p.url.includes('not.is.null')
    if (p.url.includes('/comidas?')) {
      return Response.json(archivados ? [COMIDA_ARCHIVADA] : COMIDAS)
    }
    if (p.url.includes('/alimentos?')) {
      return Response.json(archivados ? [ALIMENTO_ARCHIVADO] : ALIMENTOS)
    }
    return Response.json([])
  }
  if (p.url.includes('/rpc/')) return Response.json((p.cuerpo as { p: { id: string } }).p.id)
  return Response.json([{ id: 'x' }])
}
const error = (status: number, code: string) =>
  Response.json({ code, message: 'algo de la base' }, { status })

beforeEach(() => {
  pedir.mockReset()
})
afterEach(() => void toast.dismiss())

// ── Habituales ───────────────────────────────────────────────────────────────

it('las habituales muestran sus totales y marcan lo parcial', () => {
  abrir('/comidas')
  const tarjetas = screen.getAllByRole('listitem')
  expect(tarjetas[0]).toHaveTextContent('Arroz con huevo')
  expect(tarjetas[0]).toHaveTextContent('443 kcal')
  expect(tarjetas[0]).not.toHaveTextContent('Parcial')
  expect(tarjetas[1]).toHaveTextContent('Parcial')
  expect(tarjetas[2]).toHaveTextContent('Calorías sin dato')
})

it('con los números ocultos, o sin saber todavía si lo están, no se ven', () => {
  abrir('/comidas', TODO.slice(1))
  expect(screen.getByText('Arroz con huevo')).toBeVisible()
  expect(screen.queryByText(/kcal|Proteínas/)).toBeNull()
})

it('un error al traerlas no se ve como lista vacía', async () => {
  pedir.mockImplementation((p) => (p.url.includes('/comidas?') ? error(403, '42501') : undefined))
  abrir('/comidas', [CON_NUMEROS])
  expect(await screen.findByText('No pudimos traer tus comidas')).toBeVisible()
  expect(screen.queryByText(/Todavía no tenés/)).toBeNull()
})

it('marcar una favorita se ve enseguida, y si falla vuelve atrás', async () => {
  pedir.mockImplementation((p) => (p.metodo === 'PATCH' ? error(500, 'XX000') : undefined))
  const { usuario } = abrir('/comidas')
  const estrella = boton('Favorita: Guiso solo')
  expect(estrella).toHaveAttribute('aria-pressed', 'false')
  await usuario.click(estrella)
  expect(await screen.findByText(/No se pudo cambiar «Guiso solo»/)).toBeInTheDocument()
  expect(estrella).toHaveAttribute('aria-pressed', 'false')
  expect(pedidos('PATCH')[0].cuerpo).toEqual({ favorita: true })
})

it('borrar una pide confirmación con su nombre; cancelar no borra', async () => {
  const { usuario } = abrir('/comidas')
  await usuario.click(boton('Acciones de Guiso solo'))
  await usuario.click(await screen.findByRole('menuitem', { name: 'Borrar' }))
  const dialogo = await screen.findByRole('alertdialog', { name: '¿Borrar «Guiso solo»?' })
  await usuario.click(within(dialogo).getByRole('button', { name: 'Cancelar' }))
  expect(pedidos('DELETE')).toHaveLength(0)
  await usuario.click(boton('Acciones de Guiso solo'))
  await usuario.click(await screen.findByRole('menuitem', { name: 'Borrar' }))
  await usuario.click(await screen.findByRole('button', { name: 'Borrar' }))
  expect(await screen.findByText('Borraste «Guiso solo».')).toBeInTheDocument()
  expect(pedidos('DELETE')[0].url).toContain('id=eq.c3')
})

it('archivar se puede deshacer, y una archivada se recupera', async () => {
  const { usuario } = abrir('/comidas')
  await usuario.click(boton('Acciones de Guiso solo'))
  await usuario.click(await screen.findByRole('menuitem', { name: 'Archivar' }))
  await usuario.click(await screen.findByRole('button', { name: 'Deshacer' }))
  await waitFor(() => expect(pedidos('PATCH')).toHaveLength(2))
  expect(pedidos('PATCH')[0].cuerpo).toEqual({ archivada_en: expect.any(String) })
  expect(pedidos('PATCH')[1].cuerpo).toEqual({ archivada_en: null })

  await usuario.click(boton('Archivadas'))
  await usuario.click(await screen.findByRole('button', { name: 'Recuperar Merienda de antes' }))
  await waitFor(() => expect(pedidos('PATCH')).toHaveLength(3))
  expect(pedidos('PATCH')[2].url).toContain('id=eq.c9')
})

// ── El formulario de una comida ──────────────────────────────────────────────

it('crea una comida; si falla no pierde nada y reintenta la misma', async () => {
  let fallar = true
  pedir.mockImplementation((p) =>
    p.url.includes('guardar_comida') && fallar ? error(503, '') : undefined
  )
  const { usuario, router } = abrir('/comidas/nueva')
  await usuario.click(boton('Guardar comida'))
  expect(campo('Nombre')).toHaveAccessibleDescription('Poné un nombre.')
  expect(campo('Nombre')).toHaveFocus()
  expect(screen.getByText('Agregá al menos un alimento.')).toBeVisible()

  await usuario.type(campo('Nombre'), 'Huevos')
  await usuario.type(screen.getByRole('searchbox'), 'huevo{Enter}{Enter}')
  await usuario.click(boton('Guardar comida'))
  expect(await screen.findByText(/Lo que escribiste sigue acá/)).toBeVisible()
  expect(campo('Nombre')).toHaveValue('Huevos')

  fallar = false
  await usuario.type(campo('Nombre'), ' duros')
  await usuario.click(boton('Guardar comida'))
  await waitFor(() => expect(router.state.location.pathname).toBe('/comidas'))
  const [primero, segundo] = pedidos('POST').map((p) => (p.cuerpo as { p: object }).p)
  expect(segundo).toMatchObject({
    id: (primero as { id: string }).id,
    nombre: 'Huevos duros',
    momento: null,
    ingredientes: [{ alimento_id: 'huevo', gramos: 50, cantidad: 1, porcion_id: 'huevo-0' }],
  })
})

it('editar conserva la favorita y el momento', async () => {
  const { usuario, router } = abrir('/comidas/c1')
  await usuario.type(await screen.findByRole('textbox', { name: 'Nombre' }), ' frito')
  await usuario.click(boton('Guardar cambios'))
  await waitFor(() => expect(router.state.location.pathname).toBe('/comidas'))
  expect((pedidos('POST')[0].cuerpo as { p: object }).p).toMatchObject({
    id: 'c1',
    nombre: 'Arroz con huevo frito',
    momento: 'almuerzo',
    favorita: true,
    ingredientes: [
      { gramos: 225, cantidad: 1.5 },
      { gramos: 100, cantidad: 2 },
    ],
  })
})

it('salir con cambios pregunta; sin cambios, no', async () => {
  const { usuario } = abrir('/comidas/c1')
  await usuario.type(await screen.findByRole('textbox', { name: 'Nombre' }), '!')
  await usuario.click(screen.getByRole('link', { name: 'Salir' }))
  await usuario.click(await screen.findByRole('button', { name: 'Seguir editando' }))
  expect(campo('Nombre')).toHaveValue('Arroz con huevo!')
  await usuario.click(screen.getByRole('link', { name: 'Salir' }))
  await usuario.click(await screen.findByRole('button', { name: 'Descartar' }))
  expect(await screen.findByText('otra pantalla')).toBeVisible()
})

it('sin cambios sale sin preguntar', async () => {
  const { usuario } = abrir('/comidas/c1')
  await screen.findByRole('textbox', { name: 'Nombre' })
  await usuario.click(screen.getByRole('link', { name: 'Salir' }))
  expect(await screen.findByText('otra pantalla')).toBeVisible()
})

it('crear un alimento desde la comida lo agrega, sin guardar la comida', async () => {
  const { usuario } = abrir('/comidas/nueva')
  await usuario.type(screen.getByRole('searchbox'), 'quinoto')
  await usuario.click(boton('Crear alimento'))
  const dialogo = await screen.findByRole('dialog', { name: 'Alimento nuevo' })
  const nombre = within(dialogo).getByRole('textbox', { name: 'Nombre' })
  expect(nombre).toHaveValue('quinoto')
  await usuario.type(within(dialogo).getByRole('textbox', { name: 'Calorías (kcal)' }), '90')

  // Cerrar sin querer no lo pierde.
  await usuario.keyboard('{Escape}')
  await usuario.click(await screen.findByRole('button', { name: 'Seguir editando' }))
  await usuario.click(within(dialogo).getByRole('button', { name: 'Guardar alimento' }))

  expect(await screen.findByRole('button', { name: 'Quitar quinoto' })).toBeVisible()
  await waitFor(() => expect(screen.getByRole('searchbox')).toHaveFocus())
  expect(screen.getByRole('searchbox')).toHaveValue('')
  expect(pedir.mock.calls.some(([p]) => p.url.includes('guardar_comida'))).toBe(false)
  const guardado = pedidos('POST').find((p) => p.url.includes('/alimentos'))
  expect(guardado?.cuerpo).toMatchObject({ nombre: 'quinoto', kcal: 90, grasas_g: null })
})

// ── Alimentos ────────────────────────────────────────────────────────────────

it('la búsqueda queda en la dirección y encuentra sin acentos', async () => {
  const { usuario, router } = abrir('/comidas?pestana=alimentos')
  await usuario.type(screen.getByRole('searchbox'), 'azucar')
  const enlaces = within(screen.getByRole('tabpanel')).getAllByRole('link')
  expect(enlaces.map((e) => e.textContent)).toEqual([
    expect.stringContaining('Azúcar'),
    expect.stringContaining('Guiso de azúcar'),
  ])
  await waitFor(() => expect(router.state.location.search).toBe('?pestana=alimentos&q=azucar'))
  await usuario.click(boton('Cargados por vos'))
  expect(within(screen.getByRole('tabpanel')).getAllByRole('link')).toHaveLength(1)
})

it('uno del catálogo dice su fuente y que no está revisado, y no se edita', () => {
  abrir('/comidas/alimentos/arroz-cocido')
  expect(screen.getByRole('link', { name: /USDA FoodData Central/ })).toBeVisible()
  expect(screen.getByText('Sin revisar')).toBeVisible()
  expect(screen.queryByRole('link', { name: 'Editar' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Más acciones' })).toBeNull()
})

it('lo que falta se muestra como sin dato', () => {
  abrir('/comidas/alimentos/yogur')
  expect(screen.getByText('Fibra').nextSibling).toHaveTextContent('sin dato')
})

it('la dirección de edición de uno del catálogo no abre el formulario', async () => {
  abrir('/comidas/alimentos/arroz-cocido/editar')
  expect(await screen.findByText('Este alimento no está')).toBeVisible()
  expect(campos()).toHaveLength(0)
})

// Un formulario guarda la fila entera: con valores viejos pisaría lo que se guardó hace un momento o desde otro lado.
it.each([
  ['un alimento', '/comidas/alimentos/yogur/editar', '/alimentos?', ALIMENTOS],
  ['una comida', '/comidas/c1', '/comidas?', COMIDAS],
] as const)('editar %s espera los datos de ahora, y no abre con los viejos', async (...caso) => {
  const [, ruta, tabla, filas] = caso
  let caida = true
  pedir.mockImplementation((p) => {
    if (p.metodo !== 'GET' || !p.url.includes(tabla)) return undefined
    if (caida) return error(400, 'XX000')
    return Response.json(filas.map((f) => ({ ...f, nombre: `${f.nombre} nuevo` })))
  })
  const { usuario } = abrir(ruta)
  expect(campos()).toHaveLength(0)
  expect(await screen.findByText(/No pudimos traer/)).toBeVisible()
  expect(campos()).toHaveLength(0)
  caida = false
  await usuario.click(screen.getByRole('button', { name: /intentar/i }))
  const nombre = await screen.findByRole('textbox', { name: 'Nombre' })
  expect((nombre as HTMLInputElement).value).toMatch(/ nuevo$/)
})

it('el título de la pestaña no lleva el nombre del alimento', () => {
  abrir('/comidas/alimentos/yogur')
  expect(document.title).toBe('Alimento · Antojo')
})

it('«Mostrar solo acá» deja el foco en los valores', async () => {
  const { usuario } = abrir('/comidas/alimentos/yogur', [
    [claves.preferencias('u1'), { ocultar_numeros: true, consentimiento_en: null }],
    ...TODO.slice(1),
  ])
  await usuario.click(boton('Mostrar solo acá'))
  expect(screen.getByRole('heading', { name: 'Valores cada 100 g' })).toHaveFocus()
})

it('si está en uso no se borra: ofrece archivarlo', async () => {
  pedir.mockImplementation((p) => (p.metodo === 'DELETE' ? error(409, '23503') : undefined))
  const { usuario, router } = abrir('/comidas/alimentos/yogur')
  await usuario.click(boton('Más acciones'))
  await usuario.click(await screen.findByRole('menuitem', { name: 'Borrar' }))
  await usuario.click(await screen.findByRole('button', { name: 'Borrar' }))
  await screen.findByRole('alertdialog', { name: /está en una comida habitual/ })
  await usuario.click(boton('Archivar'))
  await waitFor(() => expect(router.state.location.pathname).toBe('/comidas'))
  expect(pedidos('PATCH')[0].cuerpo).toEqual({ archivado_en: expect.any(String) })
})

it('crea uno con los valores por porción, y muestra la conversión antes', async () => {
  const { usuario, router } = abrir('/comidas/alimentos/nuevo?nombre=Galletitas')
  await usuario.click(screen.getByRole('radio', { name: 'Por porción' }))
  await usuario.type(campo('Calorías (kcal)'), '120')
  await usuario.click(boton('Guardar alimento'))
  expect(campo(/Cuántos gramos/)).toHaveFocus()
  expect(pedidos('POST')).toHaveLength(0)
  await usuario.type(campo(/Cuántos gramos/), '30')
  expect(campo('Calorías (kcal)')).toHaveAccessibleDescription('400 kcal cada 100 g')
  await usuario.click(boton('Agregar porción'))
  expect(campo('Medida')).toHaveValue('porción')
  expect(campo('Gramos')).toHaveValue('30')
  await usuario.click(boton('Guardar alimento'))
  await waitFor(() =>
    expect(router.state.location.pathname).toMatch(/^\/comidas\/alimentos\/[^/]+$/)
  )
  const [alimento, porciones] = pedidos('POST').map((p) => p.cuerpo)
  expect(alimento).toMatchObject({ nombre: 'Galletitas', kcal: 400, proteinas_g: null })
  expect(porciones).toMatchObject([{ nombre: 'porción', gramos: 30, predeterminada: true }])
})

it('apretar Guardar no saca el foco del campo: su error correría el botón y se perdería el clic', async () => {
  const { usuario } = abrir('/comidas/alimentos/nuevo?nombre=Galletitas')
  await usuario.type(campo('Grasas (g)'), '1.500')
  await usuario.pointer({ keys: '[MouseLeft>]', target: boton('Guardar alimento') })
  expect(campo('Grasas (g)')).toHaveFocus()
  expect(campo('Grasas (g)')).toBeValid()
  await usuario.pointer({ keys: '[/MouseLeft]' })
  expect(campo('Grasas (g)')).toBeInvalid()
})
