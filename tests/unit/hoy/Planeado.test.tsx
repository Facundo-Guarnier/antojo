import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toast, Toaster } from '@/components/ui/sonner'
import type { Planeada } from '@/datos/plan'
import type { Registro } from '@/datos/registros'
import { crearClienteDeConsultas } from '@/lib/consultas'
import Hoy from '@/paginas/Hoy'
import { horaDeConfirmar } from '@/paginas/hoy/planeadas'
import { ConSesion } from '@/stories/_mocks/sesion'
import {
  aOjoDeEjemplo,
  COMIDAS,
  datosDeHoy,
  planeadaDeEjemplo,
  registroDeEjemplo,
  registrosDe,
} from '@/stories/hoy/_ejemplos'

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
const AYER = '2026-03-09'
let consultas: QueryClient
/** Se comportan como la base: una planeada tiene un solo registro, y se deduce de él que se comió. */
let planEnLaBase: Planeada[]
let registrosEnLaBase: Registro[]

const escrituras = (tabla: string) =>
  responder.mock.calls.map(([p]) => p).filter((p) => p.metodo !== 'GET' && p.tabla === tabla)
const registrados = () => escrituras('registrar_comida').map((e) => e.cuerpo.p)

function basePorDefecto({ metodo, tabla, parametros, cuerpo }: Pedido): Response {
  if (tabla === 'registrar_comida') {
    const { id, plan_id, nombre, momento } = cuerpo.p
    const planeada = planEnLaBase.find((p) => p.id === plan_id)
    if (planeada?.registro) {
      return Response.json({ id: planeada.registro.id, dia: planeada.dia, repetido: true })
    }
    const dia = planeada?.dia ?? HOY
    registrosEnLaBase.push(registroDeEjemplo(dia, momento, '12:00', nombre, { id }))
    if (planeada) {
      planeada.registro = { id, nombre, comida_id: null, dia }
      planeada.salteada = false
    }
    return Response.json({ id, dia, repetido: false })
  }
  const id = parametros.get('id')?.replace('eq.', '')
  if (tabla === 'plan' && metodo === 'PATCH') {
    Object.assign(
      planEnLaBase.find((p) => p.id === id)!,
      cuerpo
    )
    return Response.json([{ id }])
  }
  if (tabla === 'registros' && metodo === 'DELETE') {
    registrosEnLaBase = registrosEnLaBase.filter((r) => r.id !== id)
    for (const p of planEnLaBase) if (p.registro?.id === id) p.registro = null
    return Response.json([{ id }])
  }
  if (tabla === 'plan') {
    return Response.json(
      planEnLaBase.map(({ registro, ...p }) => ({ ...p, registros: registro ? [registro] : [] }))
    )
  }
  return Response.json(tabla === 'registros' ? registrosEnLaBase : [])
}

const ponerLaHora = (dia: number, hora: number, minuto = 0) =>
  vi.setSystemTime(new Date(2026, 2, dia, hora, minuto))

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  ponerLaHora(10, 14, 20)
  consultas = crearClienteDeConsultas()
  consultas.setDefaultOptions({ queries: { retry: false, staleTime: Infinity } })
  planEnLaBase = []
  registrosEnLaBase = []
  responder.mockReset()
  responder.mockImplementation(basePorDefecto)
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

function montar(
  plan: Planeada[],
  { dia = HOY, ...cambios }: Parameters<typeof datosDeHoy>[1] & { dia?: string } = {},
  sinSembrar: string[] = []
) {
  planEnLaBase = structuredClone(plan)
  registrosEnLaBase = cambios.registros ?? []
  const datos = datosDeHoy(dia, { registros: registrosEnLaBase, plan, ...cambios })
  for (const [clave, valor] of datos) {
    if (!sinSembrar.some((s) => clave.includes(s))) consultas.setQueryData(clave, valor)
  }
  const router = createMemoryRouter(
    [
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
    { initialEntries: [dia === HOY ? '/' : `/?dia=${dia}`] }
  )
  render(
    <QueryClientProvider client={consultas}>
      <ConSesion>
        <RouterProvider router={router} />
      </ConSesion>
    </QueryClientProvider>
  )
  return userEvent.setup({ pointerEventsCheck: 0 })
}

const boton = (nombre: string | RegExp) => screen.getByRole('button', { name: nombre })
const caerse = (tabla: string, metodo = 'POST') => {
  const estado = { caida: true }
  responder.mockImplementation((p) => {
    if (estado.caida && p.tabla === tabla && p.metodo === metodo) {
      throw new TypeError('Failed to fetch')
    }
    return basePorDefecto(p)
  })
  return estado
}
const arroz = () => planeadaDeEjemplo(HOY, 'almuerzo', { comida: COMIDAS[1] })

describe('«Comí esto»', () => {
  it('un toque la registra, sin hoja; un doble toque, una sola vez, y pasa a la lista de siempre', async () => {
    const usuario = montar([arroz()])
    await usuario.dblClick(boton('Comí esto: Arroz con bife'))
    expect(await screen.findByText('Registraste «Arroz con bife» (hoy, almuerzo).')).toBeVisible()
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitFor(() => expect(screen.queryByText('Lo planeado')).toBeNull())
    expect(await screen.findByRole('button', { name: 'Acciones de Arroz con bife' })).toBeVisible()
    expect(registrados()).toHaveLength(1)
    expect(registrados()[0]).toMatchObject({
      tipo: 'detallado',
      plan_id: 'p-almuerzo',
      comida_id: 'c-arroz',
      momento: 'almuerzo',
      comido_en: new Date(2026, 2, 10, 14, 20).toISOString(),
      items: [{ alimento_id: 'arroz-cocido' }, { alimento_id: 'carne' }],
    })
    // El botón se fue: el foco queda en lo comido.
    await waitFor(() => expect(screen.getByRole('group', { name: 'Lo que comiste' })).toHaveFocus())
  })

  it('una a ojo va como estimación, con lo que se sabía', async () => {
    const usuario = montar([planeadaDeEjemplo(HOY, 'cena', { tamano: 'grande', kcal: 700 })])
    await usuario.click(boton('Comí esto: Tarta inventada'))
    await waitFor(() => expect(registrados()).toHaveLength(1))
    expect(registrados()[0]).toMatchObject({
      tipo: 'estimacion',
      nombre: 'Tarta inventada',
      momento: 'cena',
      tamano: 'grande',
      kcal: 700,
      // La cena todavía no llegó: la hora es la de ahora.
      comido_en: new Date(2026, 2, 10, 14, 20).toISOString(),
    })
  })

  it('«Deshacer» la vuelve a dejar planeada, y se puede confirmar de nuevo', async () => {
    const usuario = montar([arroz()])
    await usuario.click(boton('Comí esto: Arroz con bife'))
    await usuario.click(await screen.findByRole('button', { name: 'Deshacer' }))
    await waitFor(() => expect(escrituras('registros')).toHaveLength(1))
    expect(escrituras('registros')[0].parametros.get('id')).toBe(`eq.${registrados()[0].id}`)
    await waitFor(() =>
      expect(boton('Comí esto: Arroz con bife')).toHaveAttribute('aria-disabled', 'false')
    )
    await usuario.click(boton('Comí esto: Arroz con bife'))
    await waitFor(() => expect(registrados()).toHaveLength(2))
    expect(registrados()[1].id).not.toBe(registrados()[0].id)
  })

  it('si falla la red queda planeada, y reintentar manda exactamente lo mismo', async () => {
    const red = caerse('registrar_comida')
    const usuario = montar([arroz()])
    await usuario.click(boton('Comí esto: Arroz con bife'))
    expect(await screen.findByText(/No se pudo registrar «Arroz con bife»/)).toBeVisible()
    await waitFor(() =>
      expect(boton('Comí esto: Arroz con bife')).toHaveAttribute('aria-disabled', 'false')
    )
    ponerLaHora(10, 14, 22)
    red.caida = false
    await usuario.click(boton('Comí esto: Arroz con bife'))
    expect(await screen.findByText(/^Registraste «Arroz con bife»/)).toBeVisible()
    expect(registrados()[1]).toEqual(registrados()[0])
  })

  it.each([
    ['Comí esto', 'registrar_comida', 'POST', /^Registraste «Arroz con bife»/],
    ['Lo salteé', 'plan', 'PATCH', /quedó como salteada/],
  ])('«%s»: «Reintentar» anda aunque el plan todavía se esté pidiendo', async (...caso) => {
    const [accion, tabla, metodo, hecho] = caso
    const usuario = montar([arroz()])
    responder.mockImplementation((p) => {
      if (p.tabla === tabla && p.metodo === metodo) throw new TypeError('Failed to fetch')
      // El plan no contesta.
      return p.tabla === 'plan' ? new Promise(() => {}) : basePorDefecto(p)
    })
    await usuario.click(boton(`${accion}: Arroz con bife`))
    const reintentar = await screen.findByRole('button', { name: 'Reintentar' })
    responder.mockImplementation((p) =>
      p.tabla === 'plan' && p.metodo === 'GET' ? new Promise(() => {}) : basePorDefecto(p)
    )
    await usuario.click(reintentar)
    expect(await screen.findByText(hecho)).toBeVisible()
  })

  it('si ya se había registrado en otro dispositivo lo dice, y no ofrece borrar aquello', async () => {
    const usuario = montar([arroz()])
    planEnLaBase[0].registro = { id: 'de-otro-lado', nombre: 'Sopa', comida_id: null, dia: HOY }
    await usuario.click(boton('Comí esto: Arroz con bife'))
    expect(await screen.findByText(/ya tenía un registro/)).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Deshacer' })).toBeNull()
  })

  it('en un día pasado dice «sin registrar» y queda a la hora habitual de ese día', async () => {
    const usuario = montar([planeadaDeEjemplo(AYER, 'cena')], { dia: AYER })
    expect(screen.getByText(/^Cena · sin registrar/)).toBeVisible()
    expect(document.body).not.toHaveTextContent(/salteada/)
    await usuario.click(boton('Comí esto: Tarta inventada'))
    await waitFor(() => expect(registrados()).toHaveLength(1))
    expect(registrados()[0].comido_en).toBe(new Date(2026, 2, 9, 21, 0).toISOString())
  })
})

describe('la hora al confirmar', () => {
  const BA = 'America/Argentina/Buenos_Aires'
  const a = (dia: number, hora: number, minuto = 0) =>
    new Date(Date.UTC(2026, 2, dia, hora + 3, minuto))
  it.each([
    ['el momento de ahora', 'almuerzo', a(10, 14, 20), a(10, 14, 20)],
    ['un momento que ya pasó', 'desayuno', a(10, 14, 20), a(10, 9)],
    ['un momento que no llegó', 'cena', a(10, 14, 20), a(10, 14, 20)],
    ['la madrugada, que es del mismo día', 'cena', a(11, 2, 30), a(11, 2, 30)],
    ['después de las 04:00, el día ya pasó', 'cena', a(11, 4, 1), a(10, 21)],
  ] as const)('%s', (_, momento, en, esperada) => {
    expect(horaDeConfirmar({ dia: HOY, momento }, en, BA)).toBe(esperada.toISOString())
  })
})

describe('«Comí otra cosa»', () => {
  const abrirHoja = async (usuario: ReturnType<typeof userEvent.setup>) => {
    await usuario.click(boton(/^Comí otra cosa/))
    return within(await screen.findByRole('dialog', { name: 'Comí otra cosa' }))
  }

  it('propone el momento planeado, y una habitual resuelve la planeada', async () => {
    const usuario = montar([planeadaDeEjemplo(HOY, 'desayuno')])
    const hoja = await abrirHoja(usuario)
    expect(hoja.getByLabelText('Hora')).toHaveValue('09:00')
    await usuario.click(hoja.getByRole('button', { name: /^Avena con banana/ }))
    await screen.findByText('Registraste «Avena con banana» (hoy, desayuno).')
    expect(registrados()).toMatchObject([
      { plan_id: 'p-desayuno', momento: 'desayuno', comida_id: 'c-desayuno' },
    ])
    await waitFor(() => expect(screen.queryByText('Lo planeado')).toBeNull())
  })

  it.each([
    ['a ojo', aOjoDeEjemplo(HOY, 'cena', '21:00', 'Pizza inventada'), 'estimacion'],
    ['con alimentos', registrosDe(HOY)[0], 'detallado'],
  ])('algo reciente %s también la resuelve', async (_, reciente, tipo) => {
    const usuario = montar([planeadaDeEjemplo(HOY, 'almuerzo')], { recientes: [reciente] })
    const hoja = await abrirHoja(usuario)
    await usuario.click(hoja.getByRole('button', { name: new RegExp(`^${reciente.nombre}`) }))
    await waitFor(() => expect(registrados()).toHaveLength(1))
    expect(registrados()[0]).toMatchObject({ plan_id: 'p-almuerzo', momento: 'almuerzo', tipo })
  })

  it('escrito a ojo también, y cerrar sin registrar no cambia nada', async () => {
    const usuario = montar([planeadaDeEjemplo(HOY, 'almuerzo')])
    await abrirHoja(usuario)
    await usuario.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(boton(/^Comí otra cosa/)).toHaveFocus()
    expect(registrados()).toEqual([])

    const hoja = await abrirHoja(usuario)
    await usuario.click(hoja.getByRole('tab', { name: 'A ojo' }))
    await usuario.type(hoja.getByLabelText('Qué comiste'), 'Sopa')
    await usuario.click(hoja.getByRole('button', { name: 'Registrar' }))
    await waitFor(() => expect(registrados()).toHaveLength(1))
    expect(registrados()[0]).toMatchObject({ plan_id: 'p-almuerzo', nombre: 'Sopa' })
  })

  it('el botón de siempre no toca lo planeado', async () => {
    const usuario = montar([arroz()])
    await usuario.click(screen.getAllByRole('button', { name: 'Registrar' })[0])
    const hoja = within(await screen.findByRole('dialog', { name: 'Registrar' }))
    await usuario.click(hoja.getByRole('button', { name: /^Tostada con palta/ }))
    await waitFor(() => expect(registrados()).toHaveLength(1))
    expect(registrados()[0]).not.toHaveProperty('plan_id')
    expect(boton('Comí esto: Arroz con bife')).toBeInTheDocument()
  })
})

describe('«Lo salteé»', () => {
  it('queda discreta y se puede volver atrás desde el aviso o desde la lista', async () => {
    const usuario = montar([arroz()])
    await usuario.click(boton('Lo salteé: Arroz con bife'))
    expect(await screen.findByText('Arroz con bife · Almuerzo, salteada')).toBeVisible()
    expect(registrados()).toEqual([])
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Lo planeado' })).toHaveFocus())
    await usuario.click(await screen.findByRole('button', { name: 'Deshacer' }))
    expect(await screen.findByRole('button', { name: 'Comí esto: Arroz con bife' })).toBeVisible()

    await waitFor(() =>
      expect(boton('Lo salteé: Arroz con bife')).toHaveAttribute('aria-disabled', 'false')
    )
    await usuario.click(boton('Lo salteé: Arroz con bife'))
    const volver = await screen.findByRole('button', { name: 'No lo salteé: Arroz con bife' })
    await waitFor(() => expect(volver).toHaveAttribute('aria-disabled', 'false'))
    await usuario.click(volver)
    expect(await screen.findByRole('button', { name: 'Comí esto: Arroz con bife' })).toBeVisible()
    expect(escrituras('plan').map((e) => e.cuerpo)).toEqual([
      { salteada: true },
      { salteada: false },
      { salteada: true },
      { salteada: false },
    ])
  })

  it('si falla sigue planeada y se reintenta', async () => {
    const red = caerse('plan', 'PATCH')
    const usuario = montar([arroz()])
    await usuario.click(boton('Lo salteé: Arroz con bife'))
    const reintentar = await screen.findByRole('button', { name: 'Reintentar' })
    await waitFor(() =>
      expect(boton('Lo salteé: Arroz con bife')).toHaveAttribute('aria-disabled', 'false')
    )
    red.caida = false
    await usuario.click(reintentar)
    expect(await screen.findByText('Arroz con bife · Almuerzo, salteada')).toBeVisible()
  })
})

describe('lo que se ve', () => {
  it('sin nada planeado no aparece', () => {
    montar([])
    expect(screen.queryByText('Lo planeado')).toBeNull()
    expect(screen.getByText('Todavía no anotaste nada')).toBeVisible()
  })

  it('con algo planeado, el día sin nada anotado lo dice en una línea', () => {
    montar([arroz()])
    expect(screen.getByRole('heading', { name: 'Lo planeado' })).toBeVisible()
    expect(screen.getByText('Todavía no anotaste nada.')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Registrar una comida' })).toBeNull()
  })

  it('el resumen no suma lo planeado', () => {
    montar([planeadaDeEjemplo(HOY, 'cena', { kcal: 900 })], { registros: registrosDe(HOY) })
    expect(screen.getByText('Calorías').parentElement).toHaveTextContent('565 kcal de 2.000')
    expect(screen.getByText('Cena · 900 kcal')).toBeVisible()
  })

  it('con los números ocultos no hay calorías', () => {
    montar([planeadaDeEjemplo(HOY, 'cena', { kcal: 900 })], { ocultar: true })
    expect(document.body.innerHTML).not.toMatch(/kcal|900/)
  })

  it('la registrada con fecha de otro día no desaparece sin explicación', () => {
    const registro = { id: 'r', nombre: 'Tarta inventada', comida_id: null, dia: HOY }
    montar([planeadaDeEjemplo(AYER, 'cena', { registro })], { dia: AYER })
    expect(screen.getByText(/con registro en otro día: hoy/)).toBeVisible()
  })

  it('si falla el plan, lo comido se ve y se registra igual, y se puede reintentar', async () => {
    let caida = true
    responder.mockImplementation((p) =>
      caida && p.tabla === 'plan'
        ? Response.json({ code: 'XX000', message: 'x' }, { status: 500 })
        : basePorDefecto(p)
    )
    const usuario = montar([arroz()], { registros: registrosDe(HOY) }, ['plan'])
    expect(await screen.findByText('No pudimos traer lo planeado.')).toBeVisible()
    expect(boton('Acciones de Huevos duros')).toBeVisible()
    await usuario.click(screen.getAllByRole('button', { name: 'Registrar' })[0])
    const hoja = within(await screen.findByRole('dialog'))
    await usuario.click(hoja.getByRole('button', { name: /^Tostada con palta/ }))
    await waitFor(() => expect(registrados()).toHaveLength(1))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    // Registrar vuelve a pedir el plan, que sigue fallando.
    const reintentar = await screen.findByRole('button', { name: 'Reintentar' })
    await waitFor(() => expect(reintentar).toHaveAttribute('aria-busy', 'false'))
    // Si vuelve a fallar, el botón sigue siendo el mismo y conserva el foco.
    await usuario.click(reintentar)
    await waitFor(() => expect(reintentar).toHaveAttribute('aria-busy', 'false'))
    expect(reintentar).toHaveFocus()
    caida = false
    await usuario.click(reintentar)
    expect(await screen.findByRole('button', { name: 'Comí esto: Arroz con bife' })).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Lo planeado' })).toHaveFocus()
  })
})
