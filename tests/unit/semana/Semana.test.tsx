import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toast, Toaster } from '@/components/ui/sonner'
import type { Planeada } from '@/datos/plan'
import { crearClienteDeConsultas } from '@/lib/consultas'
import Semana from '@/paginas/Semana'
import { ConSesion } from '@/stories/_mocks/sesion'
import { datosDeSemana, planDe, planeadaDeEjemplo } from '@/stories/semana/_ejemplos'

interface Pedido {
  metodo: string
  tabla: string
  parametros: URLSearchParams
  cuerpo: any // eslint-disable-line @typescript-eslint/no-explicit-any
}
const { responder } = vi.hoisted(() => ({
  responder: vi.fn<(pedido: Pedido) => Response | Promise<Response>>(),
}))

// supabase-js de verdad, con la red simulada.
vi.mock('@/lib/supabase', async () => {
  const { createClient } = await import('@supabase/supabase-js')
  return {
    supabase: createClient('http://base.prueba', 'clave', {
      db: { schema: 'antojo' },
      auth: { persistSession: false },
      global: {
        fetch: async (url, opciones) => {
          const { pathname, searchParams } = new URL(String(url))
          return responder({
            metodo: opciones?.method ?? 'GET',
            tabla: pathname.split('/').pop() ?? '',
            parametros: searchParams,
            cuerpo: opciones?.body ? JSON.parse(String(opciones.body)) : undefined,
          })
        },
      },
    }),
  }
})

/** Martes. La semana va del lunes 9 al domingo 15. */
const HOY = '2026-03-10'
const LUNES = '2026-03-09'
let consultas: QueryClient
let enLaBase: Planeada[]

const escrituras = (metodo: string) =>
  responder.mock.calls.map(([p]) => p).filter((p) => p.metodo === metodo && p.tabla === 'plan')
const idDe = (p: Pedido) => p.parametros.get('id')?.replace('eq.', '')

function basePorDefecto({ metodo, tabla, parametros, cuerpo }: Pedido): Response {
  if (metodo === 'GET') {
    if (tabla !== 'plan') return Response.json([])
    const [desde, hasta] = parametros.getAll('dia').map((v) => v.slice(4))
    const una = parametros.get('id')?.replace('eq.', '')
    return Response.json(
      enLaBase
        .filter((p) => (una ? p.id === una : p.dia >= desde && p.dia <= hasta))
        .map(({ registro, ...p }) => ({ ...p, registros: registro ? [registro] : [] }))
    )
  }
  const id = parametros.get('id')?.replace('eq.', '')
  if (metodo === 'POST') {
    enLaBase.push(...cuerpo.map((c: Planeada) => ({ ...c, comida: null, registro: null })))
    return new Response(null, { status: 201 })
  }
  if (metodo === 'DELETE') enLaBase = enLaBase.filter((p) => p.id !== id)
  else enLaBase = enLaBase.map((p) => (p.id === id ? { ...p, ...cuerpo } : p))
  return Response.json([{ id }])
}
const fallar = (metodo: string) => (p: Pedido) => {
  if (p.metodo === metodo) throw new TypeError('Failed to fetch')
  return basePorDefecto(p)
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 2, 10, 14, 20))
  consultas = crearClienteDeConsultas()
  consultas.setDefaultOptions({ queries: { retry: false, staleTime: Infinity } })
  enLaBase = planDe(LUNES)
  responder.mockReset()
  responder.mockImplementation(basePorDefecto)
  // jsdom no los trae, y los usan Radix y el shell.
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.scrollIntoView = vi.fn()
})
afterEach(() => {
  toast.dismiss()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function montar(cambios: Parameters<typeof datosDeSemana>[1] = {}, ruta = '/semana') {
  for (const [clave, valor] of datosDeSemana(HOY, { plan: enLaBase, ...cambios })) {
    consultas.setQueryData(clave, valor)
  }
  const router = createMemoryRouter(
    [
      {
        path: '/semana',
        element: (
          <>
            <Semana />
            <Toaster />
          </>
        ),
      },
      { path: '*', element: <p>otra pantalla</p> },
    ],
    { initialEntries: [ruta] }
  )
  render(
    <QueryClientProvider client={consultas}>
      <ConSesion>
        <RouterProvider router={router} />
      </ConSesion>
    </QueryClientProvider>
  )
  return { usuario: userEvent.setup({ pointerEventsCheck: 0 }), router }
}

type Usuario = ReturnType<typeof userEvent.setup>
const dia = (nombre: RegExp) => within(screen.getByRole('region', { name: nombre }))
const hojaAbierta = async () => within(await screen.findByRole('dialog'))
async function agregar(usuario: Usuario, nombre: RegExp) {
  await usuario.click(dia(nombre).getByRole('button', { name: /^Agregar/ }))
  return hojaAbierta()
}
async function abrirMenu(usuario: Usuario, enElDia: RegExp, nombre: string) {
  await usuario.click(dia(enElDia).getByRole('button', { name: `Acciones de ${nombre}` }))
  return within(await screen.findByRole('menu'))
}
const opciones = (menu: Awaited<ReturnType<typeof abrirMenu>>) =>
  menu.getAllByRole('menuitem').map((o) => o.textContent)
const deshacer = async (usuario: Usuario) =>
  usuario.click(await screen.findByRole('button', { name: 'Deshacer' }))
const GUISO = 'Guiso inventado de la abuela, el que lleva de todo un poco'

describe('la semana', () => {
  it('enlaza a Hoy solo los días que llegaron, y hoy queda a la vista', () => {
    montar()
    expect(dia(/^Lunes 9/).getByRole('link', { name: /Lunes 9/ })).toHaveAttribute(
      'href',
      '/?dia=2026-03-09'
    )
    expect(dia(/^Martes 10/).getByRole('link', { name: /Martes 10/ })).toHaveAttribute('href', '/')
    expect(dia(/^Miércoles 11/).queryByRole('link')).toBeNull()
    const hoy = screen.getByRole('region', { name: /^Martes 10/ })
    expect(hoy).toHaveAttribute('aria-current', 'date')
    expect(vi.mocked(hoy.scrollIntoView).mock.contexts).toEqual([hoy])
  })

  it('dice el estado de cada planeada', () => {
    montar()
    const lunes = dia(/^Lunes 9/)
    expect(lunes.getByText('Comida')).toBeVisible()
    expect(lunes.getByText('Otra cosa: Empanadas inventadas')).toBeVisible()
    expect(lunes.getByText('Sin registrar')).toBeVisible()
    expect(dia(/^Martes 10/).getByText('Salteada')).toBeVisible()
    expect(dia(/^Jueves 12/).getAllByText('Planeada')).toHaveLength(2)
  })

  it('todo evento muestra la misma marca, sin nada de lo que es', () => {
    montar()
    const [martes, viernes] = [/^Martes 10/, /^Viernes 13/].map((d) =>
      dia(d).getByRole('link', { name: 'Evento' })
    )
    expect(martes).toHaveAttribute('href', '/eventos/e-1')
    expect(martes.innerHTML).toBe(viernes.innerHTML)
    expect(document.documentElement.outerHTML).not.toMatch(
      /reservado|[íi]ntim|reuni[óo]n|cita|21:00/i
    )
    expect(document.title).toMatch(/^Semana/)
  })

  it('compara lo planeado con el objetivo y dice cuándo es parcial', () => {
    montar()
    const resumen = (d: RegExp) => dia(d).getByLabelText('Resumen de lo planeado')
    // La salteada no suma.
    expect(resumen(/^Martes 10/)).toHaveTextContent(/Calorías: ?[\d.]+ kcal de 2\.000/)
    expect(resumen(/^Jueves 12/)).toHaveTextContent(/Calorías:.* de 2\.000, parcial/)
    expect(dia(/^Miércoles 11/).queryByLabelText('Resumen de lo planeado')).toBeNull()
  })

  it('con los números ocultos no hay ninguno, tampoco en la hoja', async () => {
    const { usuario } = montar({ ocultar: true })
    const hoja = await agregar(usuario, /^Miércoles 11/)
    await usuario.click(hoja.getByRole('tab', { name: 'A ojo' }))
    expect(hoja.getByLabelText('Qué comida')).toBeVisible()
    expect(document.body.innerHTML).not.toMatch(/kcal|calor[ií]a|prote[ií]na/i)
  })

  it('va y vuelve entre semanas, siempre a un lunes', async () => {
    const { usuario, router } = montar()
    await usuario.click(screen.getByRole('button', { name: 'Semana siguiente' }))
    expect(router.state.location.search).toBe('?desde=2026-03-16')
    expect(await screen.findByText('Esta semana no tiene nada planeado')).toBeVisible()
    await usuario.click(screen.getByRole('button', { name: 'Esta semana' }))
    expect(router.state.location.search).toBe('')
    expect(screen.getByRole('button', { name: 'Semana anterior' })).toHaveFocus()
  })

  it('un error al traer el plan se ve como error; si fallan los eventos, el plan se ve igual', async () => {
    responder.mockImplementation((p) =>
      p.tabla === 'eventos'
        ? Response.json({ code: 'X', message: 'x' }, { status: 500 })
        : basePorDefecto(p)
    )
    montar({}, '/semana?desde=2026-03-16')
    expect(await screen.findByText(/No pudimos traer los eventos/)).toBeVisible()
    expect(screen.getByRole('region', { name: /^Lunes 16/ })).toBeVisible()
    responder.mockImplementation(() => Response.json({ code: 'X', message: 'x' }, { status: 500 }))
    await userEvent.click(screen.getByRole('button', { name: 'Semana siguiente' }))
    expect(await screen.findByText('No pudimos traer lo que planeaste')).toBeVisible()
    expect(screen.queryByText('Esta semana no tiene nada planeado')).toBeNull()
  })

  it('al reintentar los eventos, el plan y el botón siguen ahí, y el foco no se pierde', async () => {
    const falla = () => Response.json({ code: 'X', message: 'x' }, { status: 500 })
    responder.mockImplementation((p) => (p.tabla === 'eventos' ? falla() : basePorDefecto(p)))
    const { usuario } = montar({}, '/semana?desde=2026-03-16')
    await screen.findByText(/No pudimos traer los eventos/)
    let contestar = (_: Response) => {}
    responder.mockImplementation((p) =>
      p.tabla === 'eventos' ? new Promise((r) => (contestar = r)) : basePorDefecto(p)
    )
    const reintentar = screen.getByRole('button', { name: 'Reintentar' })
    await usuario.click(reintentar)
    await waitFor(() => expect(reintentar).toHaveAttribute('aria-busy', 'true'))
    expect(screen.getByRole('region', { name: /^Lunes 16/ })).toBeVisible()
    contestar(falla())
    await waitFor(() => expect(reintentar).toHaveAttribute('aria-busy', 'false'))
    expect(reintentar).toHaveFocus()

    await usuario.click(reintentar)
    await waitFor(() => expect(reintentar).toHaveAttribute('aria-busy', 'true'))
    contestar(Response.json([]))
    await waitFor(() => expect(reintentar).not.toBeInTheDocument())
    expect(screen.getByRole('group', { name: 'Los días de la semana' })).toHaveFocus()
  })
})

describe('planear', () => {
  it('una habitual con un toque; un doble toque la planea una vez, y se deshace', async () => {
    const { usuario } = montar()
    const hoja = await agregar(usuario, /^Miércoles 11/)
    await usuario.dblClick(hoja.getByRole('button', { name: /^Arroz con bife/ }))
    expect(
      await screen.findByText('Planeaste «Arroz con bife» (mañana, almuerzo).')
    ).toBeInTheDocument()
    const [{ cuerpo }, ...otras] = escrituras('POST')
    expect(otras).toEqual([])
    expect(cuerpo).toMatchObject([
      { dia: '2026-03-11', momento: 'almuerzo', comida_id: 'c-arroz', evento_id: null, kcal: null },
    ])
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(dia(/^Miércoles 11/).getByRole('button', { name: /^Agregar/ })).toHaveFocus()
    await deshacer(usuario)
    await waitFor(() => expect(escrituras('DELETE').map(idDe)).toEqual([cuerpo[0].id]))
  })

  it('a ojo: si falla, lo escrito queda y el reintento es la misma', async () => {
    responder.mockImplementation(fallar('POST'))
    const { usuario } = montar()
    const hoja = await agregar(usuario, /^Miércoles 11/)
    await usuario.click(hoja.getByRole('tab', { name: 'A ojo' }))
    await usuario.type(hoja.getByLabelText('Qué comida'), 'Sopa inventada')
    await usuario.click(hoja.getByRole('button', { name: 'Planear' }))
    expect(await hoja.findByRole('alert')).toHaveTextContent(/Revisá tu conexión/)
    responder.mockImplementation(basePorDefecto)
    await usuario.click(hoja.getByRole('button', { name: 'Planear' }))
    await screen.findByText(/Planeaste «Sopa inventada»/)
    const [primera, segunda] = escrituras('POST').map((p) => p.cuerpo)
    expect(segunda).toEqual(primera)
    expect(primera).toMatchObject([{ comida_id: null, tamano: null, kcal: null }])
  })

  it('cerrar con algo escrito pregunta', async () => {
    const { usuario } = montar()
    const hoja = await agregar(usuario, /^Miércoles 11/)
    await usuario.click(hoja.getByRole('tab', { name: 'A ojo' }))
    await usuario.type(hoja.getByLabelText('Qué comida'), 'Algo')
    await usuario.keyboard('{Escape}')
    await usuario.click(await screen.findByRole('button', { name: 'Seguir escribiendo' }))
    expect(await screen.findByLabelText('Qué comida')).toHaveValue('Algo')
  })

  it('lleva a crear un evento de ese día', async () => {
    const { usuario, router } = montar()
    const hoja = await agregar(usuario, /^Viernes 13/)
    await usuario.click(hoja.getByRole('button', { name: 'Crear un evento este día' }))
    expect(await screen.findByText('otra pantalla')).toBeVisible()
    const { pathname, search } = router.state.location
    expect(pathname + search).toBe('/eventos/nuevo?dia=2026-03-13')
  })
})

describe('el menú de cada planeada', () => {
  it('una ya comida no se edita, mueve ni saltea; una futura no se saltea', async () => {
    const { usuario } = montar()
    expect(opciones(await abrirMenu(usuario, /^Lunes 9/, 'Arroz con bife'))).toEqual([
      'Copiar a otro día',
      'Duplicar',
      'Borrar',
    ])
    await usuario.keyboard('{Escape}')
    expect(opciones(await abrirMenu(usuario, /^Jueves 12/, 'Arroz con bife'))).toEqual([
      'Editar',
      'Copiar a otro día',
      'Duplicar',
      'Mover',
      'Borrar',
    ])
  })

  it('saltea y lo deshace', async () => {
    const { usuario } = montar()
    const menu = await abrirMenu(usuario, /^Martes 10/, GUISO)
    await usuario.click(menu.getByRole('menuitem', { name: 'Saltear' }))
    await deshacer(usuario)
    await waitFor(() => expect(escrituras('PATCH')).toHaveLength(2))
    expect(escrituras('PATCH').map((p) => p.cuerpo)).toEqual([
      { salteada: true },
      { salteada: false },
    ])
  })

  it('corregir el nombre conserva las calorías exactas', async () => {
    const { usuario } = montar()
    const menu = await abrirMenu(usuario, /^Martes 10/, GUISO)
    await usuario.click(menu.getByRole('menuitem', { name: 'Editar' }))
    const hoja = await hojaAbierta()
    // En el campo entran dos decimales.
    expect(hoja.getByLabelText('Calorías (opcional)')).toHaveValue('612,35')
    await usuario.clear(hoja.getByLabelText('Qué comida'))
    await usuario.type(hoja.getByLabelText('Qué comida'), 'Guiso')
    await usuario.click(hoja.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(escrituras('PATCH')).toHaveLength(1))
    expect(escrituras('PATCH')[0].cuerpo).toEqual({
      nombre: 'Guiso',
      comida_id: null,
      tamano: 'grande',
      kcal: 612.345,
    })
  })

  it('cambiarla por una habitual borra el tamaño y las calorías, que la base no acepta juntas', async () => {
    const { usuario } = montar()
    const menu = await abrirMenu(usuario, /^Martes 10/, GUISO)
    await usuario.click(menu.getByRole('menuitem', { name: 'Editar' }))
    const hoja = await hojaAbierta()
    await usuario.click(hoja.getByRole('tab', { name: 'Habituales' }))
    await usuario.click(hoja.getByRole('button', { name: /^Tostada con palta/ }))
    await waitFor(() => expect(escrituras('PATCH')).toHaveLength(1))
    expect(escrituras('PATCH')[0].cuerpo).toEqual({
      nombre: 'Tostada con palta',
      comida_id: 'c-siempre',
      tanda_id: null,
      porciones: 1,
      tamano: null,
      kcal: null,
    })
  })

  it('copia a varios días, también de otra semana, sin el evento', async () => {
    const { usuario } = montar()
    const menu = await abrirMenu(usuario, /^Martes 10/, 'Tortilla de papa')
    await usuario.click(menu.getByRole('menuitem', { name: 'Copiar a otro día' }))
    const hoja = await hojaAbierta()
    await usuario.click(hoja.getByRole('button', { name: 'Copiar' }))
    expect(hoja.getByRole('alert')).toHaveTextContent('Elegí al menos un día.')
    await usuario.click(hoja.getByRole('button', { name: /^Viernes 13/ }))
    await usuario.click(hoja.getByRole('button', { name: 'Semana siguiente' }))
    await usuario.click(hoja.getByRole('button', { name: /^Lunes 16/ }))
    expect(hoja.getByText('Elegiste viernes 13 y lunes 16.')).toBeVisible()
    await usuario.click(hoja.getByRole('button', { name: 'Copiar' }))
    await waitFor(() => expect(escrituras('POST')).toHaveLength(1))
    expect(escrituras('POST')[0].cuerpo).toMatchObject([
      { dia: '2026-03-13', momento: 'cena', comida_id: 'c-cena', evento_id: null },
      { dia: '2026-03-16', momento: 'cena', comida_id: 'c-cena', evento_id: null },
    ])
  })

  it('mover a otro día la suelta del evento; deshacer la devuelve entera, y el foco no se pierde', async () => {
    const { usuario } = montar()
    const menu = await abrirMenu(usuario, /^Martes 10/, 'Tortilla de papa')
    await usuario.click(menu.getByRole('menuitem', { name: 'Mover' }))
    const hoja = await hojaAbierta()
    await usuario.click(hoja.getByRole('radio', { name: /^Sábado 14/ }))
    await usuario.click(hoja.getByRole('button', { name: 'Mover' }))
    expect(await dia(/^Sábado 14/).findByText('Tortilla de papa')).toBeVisible()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(document.body).not.toHaveFocus())
    await deshacer(usuario)
    await waitFor(() => expect(escrituras('PATCH')).toHaveLength(2))
    expect(escrituras('PATCH').map((p) => p.cuerpo)).toEqual([
      { dia: '2026-03-14', momento: 'cena', salteada: false, evento_id: null },
      { dia: HOY, momento: 'cena', salteada: false, evento_id: 'e-1' },
    ])
  })

  it('duplica en el mismo día', async () => {
    const { usuario } = montar()
    const menu = await abrirMenu(usuario, /^Lunes 9/, 'Fruta')
    await usuario.click(menu.getByRole('menuitem', { name: 'Duplicar' }))
    await waitFor(() => expect(escrituras('POST')).toHaveLength(1))
    expect(escrituras('POST')[0].cuerpo).toMatchObject([
      { dia: LUNES, momento: 'colacion', nombre: 'Fruta', kcal: 80 },
    ])
  })

  it('borrar se deshace con su evento y su marca de salteada', async () => {
    enLaBase = [
      planeadaDeEjemplo('p', HOY, 'cena', { nombre: 'Sopa', evento_id: 'e-1', salteada: true }),
    ]
    const { usuario } = montar()
    const menu = await abrirMenu(usuario, /^Martes 10/, 'Sopa')
    await usuario.click(menu.getByRole('menuitem', { name: 'Borrar' }))
    await deshacer(usuario)
    await waitFor(() => expect(escrituras('PATCH')).toHaveLength(1))
    const [{ cuerpo }] = escrituras('POST')
    expect(cuerpo).toMatchObject([{ dia: HOY, momento: 'cena', nombre: 'Sopa', evento_id: 'e-1' }])
    expect(idDe(escrituras('PATCH')[0])).toBe(cuerpo[0].id)
    expect(escrituras('PATCH')[0].cuerpo).toEqual({ salteada: true })
  })

  it('borrar una ya comida pregunta, porque no se puede deshacer', async () => {
    const { usuario } = montar()
    const menu = await abrirMenu(usuario, /^Lunes 9/, 'Arroz con bife')
    await usuario.click(menu.getByRole('menuitem', { name: 'Borrar' }))
    const pregunta = within(await screen.findByRole('alertdialog'))
    expect(escrituras('DELETE')).toEqual([])
    await usuario.click(pregunta.getByRole('button', { name: 'Borrar' }))
    expect(await screen.findByText('Borraste «Arroz con bife» del plan.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Deshacer' })).toBeNull()
  })

  it('si se comió desde otro dispositivo, borrarla pregunta aunque acá figure planeada', async () => {
    const { usuario } = montar()
    const registro = { id: 'r-9', nombre: 'Tortilla de papa', comida_id: 'c-cena', dia: HOY }
    enLaBase = enLaBase.map((p) => (p.nombre === 'Tortilla de papa' ? { ...p, registro } : p))
    const borrar = async () => {
      const menu = await abrirMenu(usuario, /^Martes 10/, 'Tortilla de papa')
      await usuario.click(menu.getByRole('menuitem', { name: 'Borrar' }))
      return within(await screen.findByRole('alertdialog'))
    }
    const pregunta = await borrar()
    expect(escrituras('DELETE')).toEqual([])
    await usuario.click(pregunta.getByRole('button', { name: 'Cancelar' }))
    // Cancelar deja a la vista lo que se acaba de saber.
    expect(await dia(/^Martes 10/).findByText('Comida')).toBeVisible()
    expect(escrituras('DELETE')).toEqual([])

    await usuario.click((await borrar()).getByRole('button', { name: 'Borrar' }))
    expect(await screen.findByText('Borraste «Tortilla de papa» del plan.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Deshacer' })).toBeNull()
  })

  it('si no se puede saber si ya se comió, no la borra', async () => {
    const { usuario } = montar()
    responder.mockImplementation(fallar('GET'))
    const menu = await abrirMenu(usuario, /^Martes 10/, 'Tortilla de papa')
    await usuario.click(menu.getByRole('menuitem', { name: 'Borrar' }))
    expect(await screen.findByText(/No se pudo borrar «Tortilla de papa»/)).toBeInTheDocument()
    expect(escrituras('DELETE')).toEqual([])
  })
})

describe('copiar la semana anterior', () => {
  const copiar = (usuario: Usuario) =>
    usuario.click(screen.getByRole('button', { name: 'Copiar la semana anterior' }))
  const ANTERIORES = [
    planeadaDeEjemplo('a1', '2026-03-02', 'cena', { nombre: 'Sopa', evento_id: 'e-9', kcal: 200 }),
    planeadaDeEjemplo('a2', '2026-03-08', 'almuerzo', { nombre: 'Pasta', salteada: true }),
  ]

  it('en una semana vacía copia de una, sin evento ni estado; deshacer saca todo', async () => {
    enLaBase = [...ANTERIORES]
    const { usuario } = montar({ plan: [] })
    await copiar(usuario)
    expect(await screen.findByText('Copiaste 2 comidas de la semana anterior.')).toBeInTheDocument()
    const [{ cuerpo }, ...otras] = escrituras('POST')
    expect(otras).toEqual([])
    expect(cuerpo).toMatchObject([
      { dia: '2026-03-09', momento: 'cena', nombre: 'Sopa', evento_id: null, kcal: 200 },
      { dia: '2026-03-15', momento: 'almuerzo', nombre: 'Pasta' },
    ])
    expect(cuerpo[1]).not.toHaveProperty('salteada')
    await deshacer(usuario)
    await waitFor(() =>
      expect(escrituras('DELETE').map(idDe)).toEqual(cuerpo.map((c: Planeada) => c.id))
    )
  })

  it('si ya hay cosas, pregunta antes de sumar', async () => {
    enLaBase.push(...ANTERIORES)
    const { usuario } = montar()
    await copiar(usuario)
    const pregunta = within(await screen.findByRole('alertdialog'))
    expect(pregunta.getByText(/ya tiene 8 comidas en el plan.*se suman 2 comidas/)).toBeVisible()
    await usuario.click(pregunta.getByRole('button', { name: 'Cancelar' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(escrituras('POST')).toEqual([])
    await copiar(usuario)
    await usuario.click(await screen.findByRole('button', { name: 'Sumar' }))
    await waitFor(() => expect(escrituras('POST')).toHaveLength(1))
  })

  it('si no se pudo sacar todo al deshacer, lo dice y reintenta solo lo que queda', async () => {
    enLaBase = [...ANTERIORES]
    const { usuario } = montar({ plan: [] })
    await copiar(usuario)
    await screen.findByText(/^Copiaste 2 comidas/)
    const [, segunda] = escrituras('POST')[0].cuerpo
    responder.mockImplementation((p) => {
      if (p.metodo === 'DELETE' && idDe(p) === segunda.id) throw new TypeError('Failed to fetch')
      return basePorDefecto(p)
    })
    await deshacer(usuario)
    expect(await screen.findByText(/queda 1 comida sin sacar/)).toBeInTheDocument()
    responder.mockImplementation(basePorDefecto)
    await usuario.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText(/^Deshecho/)).toBeInTheDocument()
    expect(escrituras('DELETE').map(idDe).slice(2)).toEqual([segunda.id])
  })

  it('sin nada en la anterior lo dice, y en una semana pasada no se ofrece', async () => {
    const { usuario } = montar()
    await copiar(usuario)
    expect(
      await screen.findByText('La semana anterior no tiene nada planeado.')
    ).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Semana anterior' }))
    expect(screen.queryByRole('button', { name: 'Copiar la semana anterior' })).toBeNull()
  })
})
