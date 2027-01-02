import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { estaEscribiendo } from '@/hooks/estaEscribiendo'
import { toast, Toaster } from '@/components/ui/sonner'
import { claves } from '@/datos/claves'
import type { Registro } from '@/datos/registros'
import { crearClienteDeConsultas } from '@/lib/consultas'
import Hoy from '@/paginas/Hoy'
import { ConSesion } from '@/stories/_mocks/sesion'
import { datosDeHoy, registrosDe } from '@/stories/hoy/_ejemplos'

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

const HOY = '2026-03-10'
let consultas: QueryClient
/** Lo que devolvería la base. Los registros nuevos se suman solos. */
let enLaBase: Registro[]

const escrituras = (tabla: string) =>
  responder.mock.calls.map(([p]) => p).filter((p) => p.metodo !== 'GET' && p.tabla === tabla)

function basePorDefecto({ metodo, tabla, parametros, cuerpo }: Pedido): Response {
  if (tabla === 'registrar_comida' || tabla === 'reemplazar_registro') {
    const { id } = cuerpo.p
    if (cuerpo.p_viejos) enLaBase = enLaBase.filter((r) => !cuerpo.p_viejos.includes(r.id))
    return Response.json({ id, dia: HOY, repetido: false })
  }
  if (tabla === 'guardar_comida') return Response.json(cuerpo.p.id)
  if (metodo === 'DELETE' || metodo === 'PATCH') {
    const id = parametros.get('id')?.replace('eq.', '')
    if (metodo === 'DELETE') enLaBase = enLaBase.filter((r) => r.id !== id)
    return Response.json([{ id }])
  }
  if (metodo === 'POST') return new Response(null, { status: 201 })
  return Response.json(tabla === 'registros' ? enLaBase : [])
}

/** Solo el reloj: los temporizadores siguen de verdad. Las 14:20 del dispositivo. */
const ponerLaHora = (dia: number, hora: number, minuto = 0) =>
  vi.setSystemTime(new Date(2026, 2, dia, hora, minuto))

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  ponerLaHora(10, 14, 20)
  consultas = crearClienteDeConsultas()
  consultas.setDefaultOptions({ queries: { retry: false, staleTime: Infinity } })
  enLaBase = registrosDe(HOY)
  responder.mockReset()
  responder.mockImplementation(basePorDefecto)
  // jsdom no los trae, y los usan Radix y el shell.
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.scrollIntoView ??= () => {}
})
afterEach(() => {
  toast.dismiss()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

/** Con una pantalla antes, para poder ir «atrás». */
const crearRouter = (ruta = '/') =>
  createMemoryRouter(
    [
      { path: '/comidas', element: <p>otra pantalla</p> },
      {
        path: '/',
        element: (
          <>
            <Hoy />
            <Toaster />
          </>
        ),
      },
    ],
    { initialEntries: ['/comidas', ruta] }
  )

function montar(cambios: Parameters<typeof datosDeHoy>[1] = {}, ruta = '/') {
  for (const [clave, valor] of datosDeHoy(HOY, { registros: enLaBase, ...cambios })) {
    consultas.setQueryData(clave, valor)
  }
  const router = crearRouter(ruta)
  const vista = render(
    <QueryClientProvider client={consultas}>
      <ConSesion>
        <RouterProvider router={router} />
      </ConSesion>
    </QueryClientProvider>
  )
  return { usuario: userEvent.setup({ pointerEventsCheck: 0 }), router, ...vista }
}

const titulo = () => screen.getByRole('heading', { level: 1 })
async function abrirHoja(usuario: ReturnType<typeof userEvent.setup>) {
  await usuario.click(screen.getAllByRole('button', { name: 'Registrar' })[0])
  return within(await screen.findByRole('dialog'))
}
async function elegirAccion(
  usuario: ReturnType<typeof userEvent.setup>,
  nombre: string,
  accion: string
) {
  await usuario.click(screen.getByRole('button', { name: `Acciones de ${nombre}` }))
  await usuario.click(await screen.findByRole('menuitem', { name: accion }))
}

describe('el día', () => {
  it('antes de las 04:00 hoy es el día anterior, y al pasar se actualiza sola', () => {
    ponerLaHora(11, 3, 59)
    montar()
    expect(screen.getByLabelText('Ir a una fecha')).toHaveValue('2026-03-10')
    ponerLaHora(11, 4, 0)
    act(() => void window.dispatchEvent(new Event('focus')))
    expect(titulo()).toHaveTextContent('Hoy')
    expect(screen.getByLabelText('Ir a una fecha')).toHaveValue('2026-03-11')
  })

  it('mirando ayer, el cambio de día no mueve la vista', () => {
    montar({}, '/?dia=2026-03-09')
    expect(titulo()).toHaveTextContent('Ayer')
    ponerLaHora(11, 4, 0)
    act(() => void window.dispatchEvent(new Event('focus')))
    expect(screen.getByLabelText('Ir a una fecha')).toHaveValue('2026-03-09')
  })

  it('va y vuelve, y no pasa de hoy', async () => {
    const { usuario } = montar()
    const siguiente = screen.getByRole('button', { name: 'Día siguiente' })
    await usuario.click(siguiente)
    expect(titulo()).toHaveTextContent('Hoy')
    await usuario.click(screen.getByRole('button', { name: 'Día anterior' }))
    expect(titulo()).toHaveTextContent('Ayer')
    fireEvent.change(screen.getByLabelText('Ir a una fecha'), { target: { value: '2026-03-11' } })
    expect(titulo()).toHaveTextContent('Ayer')
    await usuario.click(screen.getByRole('button', { name: 'Ir a hoy' }))
    expect(titulo()).toHaveTextContent('Hoy')
    // El botón se fue: el foco no se pierde con él.
    expect(screen.getByRole('button', { name: 'Día anterior' })).toHaveFocus()
  })

  it('una fecha futura en la dirección muestra hoy', () => {
    montar({}, '/?dia=2030-01-01')
    expect(titulo()).toHaveTextContent('Hoy')
  })
})

describe('el resumen', () => {
  const dato = (nombre: string) => screen.getByText(nombre).parentElement

  it('compara con el objetivo y dice cuándo es parcial, sin inventar un 0', () => {
    montar()
    expect(dato('Calorías')).toHaveTextContent('565 kcal de 2.000, parcial')
    expect(dato('Fibra')).toHaveTextContent(/g, parcial$/)
  })

  it('si no se conoce nada, «Sin dato»', () => {
    montar({ registros: registrosDe(HOY).slice(2), objetivos: [] })
    expect(dato('Calorías')).toHaveTextContent('CaloríasSin dato')
    expect(dato('Calorías')).not.toHaveTextContent('0')
  })

  it('pasarse del objetivo no se marca de ninguna forma', () => {
    montar({
      registros: registrosDe(HOY).slice(0, 2),
      objetivos: [
        {
          id: 'o',
          vigente_desde: HOY,
          kcal: 100,
          proteinas_g: null,
          carbohidratos_g: null,
          grasas_g: null,
          fibra_g: null,
        },
      ],
    })
    expect(dato('Calorías')?.textContent).toBe('Calorías565 kcal de 100')
    expect(dato('Calorías')?.innerHTML).not.toMatch(/error/)
  })

  it('con los números ocultos no hay calorías en ningún lado, tampoco en las hojas', async () => {
    const { usuario } = montar({ ocultar: true })
    expect(document.body.innerHTML).not.toMatch(/kcal|calor[ií]a|prote[ií]na/i)
    const hoja = await abrirHoja(usuario)
    await usuario.click(hoja.getByRole('tab', { name: 'A ojo' }))
    expect(hoja.getByLabelText('Qué comiste')).toBeVisible()
    expect(document.body.innerHTML).not.toMatch(/kcal|calor[ií]a/i)
  })

  it('si no se pudieron leer las preferencias, no arriesga los números', async () => {
    responder.mockImplementation((p) =>
      p.tabla === 'preferencias'
        ? Response.json({ code: 'XX000', message: 'x' }, { status: 400 })
        : basePorDefecto(p)
    )
    for (const [clave, valor] of datosDeHoy(HOY)) {
      if (!clave.includes('preferencias')) consultas.setQueryData(clave, valor)
    }
    render(
      <QueryClientProvider client={consultas}>
        <ConSesion>
          <RouterProvider router={crearRouter()} />
        </ConSesion>
      </QueryClientProvider>
    )
    expect(await screen.findByText(/No pudimos leer tus preferencias/)).toBeVisible()
    expect(document.body.innerHTML).not.toMatch(/kcal/)
  })
})

it('un error al traer lo comido se ve como error, no como un día vacío', async () => {
  responder.mockImplementation((p) =>
    p.tabla === 'registros'
      ? Response.json({ code: 'XX000', message: 'x' }, { status: 500 })
      : basePorDefecto(p)
  )
  montar({}, '/?dia=2026-03-09')
  expect(await screen.findByText('No pudimos traer lo que registraste')).toBeVisible()
  expect(screen.queryByText('Este día no tiene nada anotado')).toBeNull()
  responder.mockImplementation((p) =>
    p.tabla === 'registros' ? Response.json([]) : basePorDefecto(p)
  )
  await userEvent.click(screen.getByRole('button', { name: /intentar/i }))
  expect(await screen.findByText('Este día no tiene nada anotado')).toBeVisible()
})

describe('registrar', () => {
  it('una habitual son dos toques; un doble toque la registra una sola vez', async () => {
    const { usuario } = montar()
    const hoja = await abrirHoja(usuario)
    await usuario.dblClick(hoja.getByRole('button', { name: /^Tostada con palta/ }))
    expect(await screen.findByText(/Registraste «Tostada con palta»/)).toBeInTheDocument()
    const [{ cuerpo }, ...otras] = escrituras('registrar_comida')
    expect(otras).toEqual([])
    expect(cuerpo.p).toMatchObject({
      momento: 'almuerzo',
      comida_id: 'c-siempre',
      items: [{ alimento_id: 'arroz-cocido' }, { alimento_id: 'carne' }],
    })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('deshacer borra lo que se acaba de registrar', async () => {
    const { usuario } = montar()
    const hoja = await abrirHoja(usuario)
    await usuario.click(hoja.getByRole('button', { name: /^Tostada con palta/ }))
    await usuario.click(await screen.findByRole('button', { name: 'Deshacer' }))
    await waitFor(() => expect(escrituras('registros')).toHaveLength(1))
    const [{ metodo, parametros }] = escrituras('registros')
    expect(metodo).toBe('DELETE')
    expect(parametros.get('id')).toBe(`eq.${escrituras('registrar_comida')[0].cuerpo.p.id}`)
  })

  it('ofrece primero las del momento, y las de otros a un toque', async () => {
    const { usuario } = montar()
    const hoja = await abrirHoja(usuario)
    expect(hoja.queryByRole('button', { name: /Avena con banana/ })).toBeNull()
    await usuario.click(hoja.getByRole('button', { name: /habituales de otros momentos \(2\)/ }))
    expect(hoja.getByRole('button', { name: /Avena con banana/ })).toBeVisible()
    // El foco pasa a la primera que se sumó.
    expect(hoja.getByRole('button', { name: /Tortilla de papa/ })).toHaveFocus()
  })

  it('sin nada para repetir en ese momento, lo dice de ese momento', async () => {
    const { usuario } = montar({ comidas: [], recientes: [] })
    const hoja = await abrirHoja(usuario)
    expect(hoja.getByText('Todavía no hay nada para repetir en almuerzo')).toBeVisible()
  })

  it.each([
    ['las 04:00', [11, 3, 58], [11, 4, 1], 'cena'],
    ['las 16:00', [10, 15, 59], [10, 16, 1], 'almuerzo'],
  ] as const)(
    'si dan %s con la hoja abierta, el momento y la hora no cambian solos',
    async (_, [dia, hora, minuto], despues, momento) => {
      ponerLaHora(dia, hora, minuto)
      const { usuario } = montar({ comidas: [], recientes: [] })
      const hoja = await abrirHoja(usuario)
      const alAbrir = new Date()
      const horaPropuesta = (hoja.getByLabelText('Hora') as HTMLInputElement).value
      const [diaDespues, horaDespues, minutoDespues] = despues
      ponerLaHora(diaDespues, horaDespues, minutoDespues)
      act(() => void window.dispatchEvent(new Event('focus')))
      expect(hoja.getByLabelText('Hora')).toHaveValue(horaPropuesta)
      await usuario.click(hoja.getByRole('tab', { name: 'A ojo' }))
      await usuario.type(hoja.getByLabelText('Qué comiste'), 'Sopa')
      await usuario.click(hoja.getByRole('button', { name: 'Registrar' }))
      await waitFor(() => expect(escrituras('registrar_comida')).toHaveLength(1))
      expect(escrituras('registrar_comida')[0].cuerpo.p).toMatchObject({
        momento,
        comido_en: alAbrir.toISOString(),
      })
    }
  )

  it('a ojo: si falla, lo escrito queda y el reintento es el mismo registro', async () => {
    let caida = true
    responder.mockImplementation((p) => {
      if (p.tabla === 'registrar_comida' && caida) throw new TypeError('Failed to fetch')
      return basePorDefecto(p)
    })
    const { usuario } = montar()
    const hoja = await abrirHoja(usuario)
    await usuario.click(hoja.getByRole('tab', { name: 'A ojo' }))
    await usuario.type(hoja.getByLabelText('Qué comiste'), 'Empanadas inventadas')
    await usuario.click(hoja.getByRole('radio', { name: 'Chica' }))
    await usuario.click(hoja.getByRole('button', { name: 'Registrar' }))
    expect(await hoja.findByRole('alert')).toHaveTextContent(/Revisá tu conexión/)
    expect(hoja.getByLabelText('Qué comiste')).toHaveValue('Empanadas inventadas')
    caida = false
    await usuario.click(hoja.getByRole('button', { name: 'Registrar' }))
    await screen.findByText(/Registraste «Empanadas inventadas»/)
    const [primero, segundo] = escrituras('registrar_comida').map((e) => e.cuerpo.p)
    expect(segundo).toEqual(primero)
    expect(primero).toMatchObject({ tipo: 'estimacion', tamano: 'chica', kcal: null })
  })

  it('con varios alimentos ofrece guardarla como habitual; el registro ya está hecho', async () => {
    const { usuario } = montar()
    const hoja = await abrirHoja(usuario)
    await usuario.click(hoja.getByRole('tab', { name: 'Alimentos' }))
    await usuario.click(hoja.getByRole('searchbox'))
    await usuario.keyboard('huevo{Enter}{Enter}arroz coc{Enter}{Enter}')
    expect(hoja.getByLabelText('Nombre')).toHaveValue('Huevo duro y Arroz blanco')
    await usuario.click(hoja.getByRole('button', { name: 'Registrar' }))
    await usuario.click(await hoja.findByRole('button', { name: 'Guardar como habitual' }))
    await waitFor(() => expect(escrituras('guardar_comida')).toHaveLength(1))
    expect(escrituras('registrar_comida')).toHaveLength(1)
    expect(escrituras('guardar_comida')[0].cuerpo.p).toMatchObject({
      nombre: 'Huevo duro y Arroz blanco',
      momento: 'almuerzo',
      ingredientes: [
        { alimento_id: 'huevo', gramos: 50, porcion_id: 'huevo-0' },
        { alimento_id: 'arroz-cocido', gramos: 150 },
      ],
    })
  })

  it('si no la guarda como habitual, el aviso con «Deshacer» llega al cerrar', async () => {
    const { usuario } = montar()
    const hoja = await abrirHoja(usuario)
    await usuario.click(hoja.getByRole('tab', { name: 'Alimentos' }))
    await usuario.click(hoja.getByRole('searchbox'))
    await usuario.keyboard('huevo{Enter}{Enter}arroz coc{Enter}{Enter}')
    await usuario.click(hoja.getByRole('button', { name: 'Registrar' }))
    const ahoraNo = await hoja.findByRole('button', { name: 'Ahora no' })
    expect(screen.queryByText(/^Registraste/)).toBeNull()
    await usuario.click(ahoraNo)
    expect(await screen.findByRole('button', { name: 'Deshacer' })).toBeInTheDocument()
    expect(escrituras('guardar_comida')).toEqual([])
  })

  it('una hora que todavía no pasó no se registra', async () => {
    const { usuario } = montar()
    const hoja = await abrirHoja(usuario)
    fireEvent.change(hoja.getByLabelText('Hora'), { target: { value: '18:00' } })
    expect(hoja.getByText('Esa hora todavía no pasó.')).toBeVisible()
    await usuario.click(hoja.getByRole('button', { name: /^Tostada con palta/ }))
    expect(hoja.getByRole('alert')).toHaveTextContent('Revisá la hora')
    expect(escrituras('registrar_comida')).toEqual([])
  })

  it('cerrar con algo cargado pregunta, y se puede seguir', async () => {
    const { usuario } = montar()
    const hoja = await abrirHoja(usuario)
    await usuario.click(hoja.getByRole('tab', { name: 'A ojo' }))
    await usuario.type(hoja.getByLabelText('Qué comiste'), 'Algo')
    await usuario.keyboard('{Escape}')
    await usuario.click(await screen.findByRole('button', { name: 'Seguir cargando' }))
    expect(await screen.findByLabelText('Qué comiste')).toHaveValue('Algo')
  })

  it('«atrás» cierra la hoja en vez de salir, y con algo cargado pregunta', async () => {
    const { usuario, router } = montar()
    const atras = () => act(() => router.navigate(-1))
    await abrirHoja(usuario)
    await atras()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(router.state.location.pathname).toBe('/')

    const hoja = await abrirHoja(usuario)
    await usuario.click(hoja.getByRole('tab', { name: 'A ojo' }))
    await usuario.type(hoja.getByLabelText('Qué comiste'), 'Algo')
    await atras()
    await usuario.click(await screen.findByRole('button', { name: 'Seguir cargando' }))
    expect(await screen.findByLabelText('Qué comiste')).toHaveValue('Algo')
    expect(router.state.location.pathname).toBe('/')
    await atras()
    await usuario.click(await screen.findByRole('button', { name: 'Salir sin registrar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await atras()
    expect(await screen.findByText('otra pantalla')).toBeVisible()
  })

  it('recargar avisa solo si hay algo cargado', async () => {
    const recargar = () => {
      const evento = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(evento)
      return evento.defaultPrevented
    }
    const { usuario } = montar()
    const hoja = await abrirHoja(usuario)
    expect(recargar()).toBe(false)
    await usuario.click(hoja.getByRole('tab', { name: 'A ojo' }))
    await usuario.type(hoja.getByLabelText('Qué comiste'), 'Algo')
    expect(recargar()).toBe(true)
  })
})

describe('lo ya registrado', () => {
  it('cambiar solo el nombre no rehace los nutrientes', async () => {
    const { usuario } = montar()
    await elegirAccion(usuario, 'Arroz con bife', 'Editar')
    const hoja = within(await screen.findByRole('dialog'))
    const nombre = hoja.getByLabelText('Nombre')
    await usuario.clear(nombre)
    await usuario.type(nombre, 'Bife con arroz')
    await usuario.click(hoja.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(escrituras('registros')).toHaveLength(1))
    expect(escrituras('registros')[0]).toMatchObject({
      metodo: 'PATCH',
      cuerpo: { nombre: 'Bife con arroz' },
    })
    expect(Object.keys(escrituras('registros')[0].cuerpo)).toEqual(['nombre'])
    expect(escrituras('reemplazar_registro')).toEqual([])
  })

  it('cambiar el nombre de una estimación la reemplaza: también está en su ítem', async () => {
    const { usuario } = montar()
    const original = registrosDe(HOY)[2]
    await elegirAccion(usuario, original.nombre, 'Editar')
    const hoja = within(await screen.findByRole('dialog'))
    await usuario.clear(hoja.getByLabelText('Qué comiste'))
    await usuario.type(hoja.getByLabelText('Qué comiste'), 'Otra cosa')
    await usuario.click(hoja.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(escrituras('reemplazar_registro')).toHaveLength(1))
    expect(escrituras('reemplazar_registro')[0].cuerpo).toMatchObject({
      p_viejos: [original.id],
      p: {
        tipo: 'estimacion',
        nombre: 'Otra cosa',
        tamano: original.tamano,
        kcal: original.items[0]?.kcal ?? null,
        comido_en: original.comido_en,
      },
    })
    expect(escrituras('registros')).toEqual([])
  })

  it('cambiar una cantidad lo reemplaza en un solo pedido, con la hora original', async () => {
    const { usuario } = montar()
    const original = registrosDe(HOY)[1]
    await elegirAccion(usuario, 'Arroz con bife', 'Editar')
    const hoja = within(await screen.findByRole('dialog'))
    await usuario.click(hoja.getByRole('button', { name: 'Más Arroz blanco, cocido' }))
    await usuario.click(hoja.getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByText('Cambios guardados.')).toBeInTheDocument()
    const pedidos = responder.mock.calls.map(([p]) => p).filter((p) => p.metodo !== 'GET')
    expect(pedidos.map((p) => p.tabla)).toEqual(['reemplazar_registro'])
    expect(pedidos[0].cuerpo).toMatchObject({
      p_viejos: [original.id],
      p: {
        comido_en: original.comido_en,
        comida_id: 'c-arroz',
        items: [{ gramos: 225, cantidad: 1.5 }, { gramos: 110 }],
      },
    })
  })

  it('si se perdió la respuesta y se ajusta algo más, el intento anterior también se reemplaza', async () => {
    let caida = true
    responder.mockImplementation((p) => {
      if (p.tabla === 'reemplazar_registro' && caida) throw new TypeError('Failed to fetch')
      return basePorDefecto(p)
    })
    const { usuario } = montar()
    await elegirAccion(usuario, 'Arroz con bife', 'Editar')
    const hoja = within(await screen.findByRole('dialog'))
    await usuario.click(hoja.getByRole('button', { name: 'Más Arroz blanco, cocido' }))
    await usuario.click(hoja.getByRole('button', { name: 'Guardar' }))
    expect(await hoja.findByText(/No se pudieron guardar los cambios/)).toBeVisible()
    caida = false
    await usuario.click(hoja.getByRole('button', { name: 'Más Arroz blanco, cocido' }))
    await usuario.click(hoja.getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByText('Cambios guardados.')).toBeInTheDocument()
    const [primero, segundo] = escrituras('reemplazar_registro').map((e) => e.cuerpo)
    expect(segundo.p.id).not.toBe(primero.p.id)
    expect(segundo.p_viejos).toEqual([registrosDe(HOY)[1].id, primero.p.id])
  })

  it('si ya se borró desde otro lado, lo dice y no avisa que se guardó', async () => {
    responder.mockImplementation((p) =>
      p.tabla === 'reemplazar_registro'
        ? Response.json({ code: '22023', message: 'no_existe' }, { status: 400 })
        : basePorDefecto(p)
    )
    const { usuario } = montar()
    await elegirAccion(usuario, 'Arroz con bife', 'Editar')
    const hoja = within(await screen.findByRole('dialog'))
    await usuario.click(hoja.getByRole('button', { name: 'Más Arroz blanco, cocido' }))
    await usuario.click(hoja.getByRole('button', { name: 'Guardar' }))
    expect(await hoja.findByText(/puede haberse borrado desde otro dispositivo/)).toBeVisible()
    expect(screen.queryByText('Cambios guardados.')).toBeNull()
  })

  it('avisa si un alimento ya no está antes de sacarlo', async () => {
    const registros = registrosDe(HOY)
    registros[1].items[1].alimento_id = null
    const { usuario } = montar({ registros })
    await usuario.click(screen.getByRole('button', { name: 'Acciones de Arroz con bife' }))
    expect(await screen.findByRole('menuitem', { name: /^Repetir/ })).toHaveAttribute(
      'aria-disabled',
      'true'
    )
    await usuario.click(screen.getByRole('menuitem', { name: 'Editar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/Carne vacuna magra.*se saca/)
  })

  it('repetir lo registra ahora, en el momento que corresponde a la hora', async () => {
    const { usuario } = montar()
    await elegirAccion(usuario, 'Huevos duros', 'Repetir ahora')
    expect(await screen.findByText('Registraste «Huevos duros» (hoy, almuerzo).')).toBeVisible()
    expect(escrituras('registrar_comida')[0].cuerpo.p).toMatchObject({
      momento: 'almuerzo',
      comido_en: new Date(2026, 2, 10, 14, 20).toISOString(),
    })
  })

  it('un «Repetir ahora» que falló: reintentar es el mismo, y tocarlo otro día es otra comida', async () => {
    let caida = true
    responder.mockImplementation((p) => {
      if (p.tabla === 'registrar_comida' && caida) throw new TypeError('Failed to fetch')
      return basePorDefecto(p)
    })
    const { usuario } = montar()
    await elegirAccion(usuario, 'Huevos duros', 'Repetir ahora')
    await usuario.click(await screen.findByRole('button', { name: 'Reintentar' }))
    await waitFor(() => expect(escrituras('registrar_comida')).toHaveLength(2))
    // El reintento también falló.
    await waitFor(() => expect(screen.getAllByText(/No se pudo repetir/).length).toBeGreaterThan(1))
    ponerLaHora(10, 14, 23)
    await elegirAccion(usuario, 'Huevos duros', 'Repetir ahora')
    await waitFor(() => expect(escrituras('registrar_comida')).toHaveLength(3))
    caida = false
    ponerLaHora(11, 13, 0)
    await elegirAccion(usuario, 'Huevos duros', 'Repetir ahora')
    expect(await screen.findByText(/Registraste «Huevos duros»/)).toBeInTheDocument()
    const [primero, segundo, tercero, cuarto] = escrituras('registrar_comida').map(
      (e) => e.cuerpo.p
    )
    expect(segundo).toEqual(primero)
    expect(tercero).toEqual(primero)
    expect(cuarto.id).not.toBe(primero.id)
    expect(cuarto.comido_en).toBe(new Date(2026, 2, 11, 13, 0).toISOString())
  })

  it('borrar pregunta, y cancelar no toca nada', async () => {
    const { usuario } = montar()
    await elegirAccion(usuario, 'Huevos duros', 'Borrar')
    await usuario.click(await screen.findByRole('button', { name: 'Cancelar' }))
    expect(escrituras('registros')).toEqual([])
    await elegirAccion(usuario, 'Huevos duros', 'Borrar')
    await usuario.click(await screen.findByRole('button', { name: 'Borrar' }))
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Acciones de Huevos duros' })).toBeNull()
    )
    await waitFor(() => expect(screen.getByRole('group', { name: 'Lo que comiste' })).toHaveFocus())
  })
})

describe('el cierre del día', () => {
  const grupo = (nombre: string) => within(screen.getByRole('radiogroup', { name: nombre }))

  it('un toque guarda la sensación y tocarla de nuevo la borra', async () => {
    const { usuario } = montar()
    const alta = grupo('Energía').getByRole('radio', { name: '5, muy alta' })
    await usuario.click(alta)
    expect(alta).toBeChecked()
    await waitFor(() => expect(escrituras('sensaciones')).toHaveLength(1))
    expect(escrituras('sensaciones')[0].cuerpo).toEqual({ dia: HOY, grupo: 'energia', valor: 5 })
    await usuario.click(alta)
    expect(alta).not.toBeChecked()
    await waitFor(() => expect(escrituras('sensaciones')[1]?.metodo).toBe('DELETE'))
    expect(escrituras('sensaciones')[1].parametros.get('grupo')).toBe('eq.energia')
  })

  it('si no se pudo guardar vuelve a lo anterior y se puede reintentar', async () => {
    let caida = true
    responder.mockImplementation((p) => {
      if (p.tabla === 'sensaciones' && p.metodo === 'POST' && caida) {
        return Response.json({ code: 'XX000', message: 'x' }, { status: 500 })
      }
      return basePorDefecto(p)
    })
    const { usuario } = montar({ sensaciones: { deseo: 2 } })
    await usuario.click(grupo('Deseo').getByRole('radio', { name: '4' }))
    expect(await screen.findByText(/No se pudo guardar esa sensación/)).toBeInTheDocument()
    expect(grupo('Deseo').getByRole('radio', { name: '4' })).not.toBeChecked()
    caida = false
    await usuario.click(screen.getByRole('button', { name: 'Reintentar' }))
    await waitFor(() => expect(screen.getByText('Guardado')).toBeVisible())
    expect(grupo('Deseo').getByRole('radio', { name: '4' })).toBeChecked()
  })

  it('las horas de sueño se guardan al salir del campo; una que no sirve no se manda', async () => {
    const { usuario } = montar()
    const horas = screen.getByLabelText('Horas de sueño')
    await usuario.type(horas, '30')
    await usuario.tab()
    expect(horas).toBeInvalid()
    expect(escrituras('dias')).toEqual([])
    await usuario.clear(horas)
    await usuario.type(horas, '7,5')
    await usuario.tab()
    await waitFor(() => expect(escrituras('dias')).toHaveLength(1))
    expect(escrituras('dias')[0].cuerpo).toEqual({ dia: HOY, sueno_horas: 7.5 })
  })

  it('lo escrito en las notas se guarda en su día aunque se cambie de día enseguida', async () => {
    const { usuario } = montar()
    fireEvent.change(screen.getByLabelText('Notas'), { target: { value: 'nota inventada' } })
    await usuario.click(screen.getByRole('button', { name: 'Día anterior' }))
    await waitFor(() => expect(escrituras('dias')).toHaveLength(1))
    expect(escrituras('dias')[0].cuerpo).toEqual({ dia: HOY, notas: 'nota inventada' })
  })

  it('si fallan las notas, el texto queda y se reintenta', async () => {
    let caida = true
    responder.mockImplementation((p) => {
      if (p.tabla === 'dias' && p.metodo === 'POST' && caida) throw new TypeError('Failed to fetch')
      return basePorDefecto(p)
    })
    const { usuario } = montar()
    const notas = screen.getByLabelText('Notas')
    await usuario.type(notas, 'algo')
    await usuario.tab()
    expect(await screen.findByText(/Lo que escribiste sigue acá/)).toBeVisible()
    expect(notas).toHaveValue('algo')
    expect(estaEscribiendo()).toBe(true)
    caida = false
    await usuario.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('Guardado')).toBeVisible()
    await waitFor(() => expect(estaEscribiendo()).toBe(false))
  })

  it('marcar el día completo guarda solo eso', async () => {
    const { usuario } = montar({ dia: { notas: 'x' } })
    await usuario.click(screen.getByRole('switch', { name: 'Día completo' }))
    await waitFor(() => expect(escrituras('dias')).toHaveLength(1))
    expect(escrituras('dias')[0].cuerpo).toEqual({ dia: HOY, completo: true })
  })
})

it('las claves de la siembra son las que usa la pantalla', () => {
  montar()
  expect(consultas.getQueryData(claves.registrosDelDia('u1', HOY))).toHaveLength(3)
  expect(responder).not.toHaveBeenCalled()
})
