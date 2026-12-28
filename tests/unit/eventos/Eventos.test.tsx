import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EventosDelDia } from '@/components/eventos/EventosDelDia'
import { toast } from '@/components/ui/sonner'
import type { Evento } from '@/datos/eventos'
import PaginaDeEvento from '@/paginas/eventos/PaginaDeEvento'
import PaginaEditarEvento from '@/paginas/eventos/PaginaEditarEvento'
import { eventoDeEjemplo } from '@/stories/eventos/_ejemplos'
import { registrosDe } from '@/stories/hoy/_ejemplos'
import { montar } from '../comidas/_montar'

interface Pedido {
  metodo: string
  tabla: string
  parametros: URLSearchParams
  cuerpo: any // eslint-disable-line @typescript-eslint/no-explicit-any
}
const { responder } = vi.hoisted(() => ({
  responder: vi.fn<(p: Pedido) => Response | Promise<Response>>(),
}))
vi.mock('@/lib/supabase', async () => {
  const { createClient } = await import('@supabase/supabase-js')
  return {
    supabase: createClient('http://base.prueba', 'clave', {
      db: { schema: 'antojo' },
      auth: { persistSession: false },
      global: {
        fetch: async (url, o) => {
          const { pathname, searchParams } = new URL(String(url))
          return responder({
            metodo: o?.method ?? 'GET',
            tabla: pathname.split('/').pop() ?? '',
            parametros: searchParams,
            cuerpo: o?.body ? JSON.parse(String(o.body)) : undefined,
          })
        },
      },
    }),
  }
})
// La hoja tiene sus pruebas: acá importa con qué se abre.
vi.mock('@/paginas/semana/HojaDePlanear', () => ({
  HojaDePlanear: ({ dia, momento, evento_id }: Record<string, string>) => (
    <p>{`planear ${dia} ${momento} ${evento_id}`}</p>
  ),
}))

const HOY = '2026-03-10'
const AYER = '2026-03-09'
let enLaBase: Evento[]

const falla = () => Response.json({ code: 'XX000', message: 'x' }, { status: 400 })
const escrituras = () => responder.mock.calls.map(([p]) => p).filter((p) => p.metodo !== 'GET')

function basePorDefecto({ metodo, tabla, parametros, cuerpo }: Pedido): Response {
  const id = parametros.get('id')?.replace('eq.', '')
  if (tabla === 'registros') return Response.json(registrosDe(HOY))
  if (tabla !== 'eventos') return Response.json([])
  if (metodo === 'POST') {
    const previo = enLaBase.find((e) => e.id === cuerpo.id)
    enLaBase = [
      ...enLaBase.filter((e) => e !== previo),
      { ...(previo ?? eventoDeEjemplo(cuerpo.id, cuerpo.dia, cuerpo.tipo)), ...cuerpo },
    ]
    return new Response(null, { status: 201 })
  }
  if (metodo === 'PATCH') {
    if (!enLaBase.some((e) => e.id === id)) return Response.json([])
    enLaBase = enLaBase.map((e) => (e.id === id ? { ...e, ...cuerpo } : e))
    return Response.json([{ id }])
  }
  if (metodo === 'DELETE') {
    enLaBase = enLaBase.filter((e) => e.id !== id)
    return Response.json([{ id }])
  }
  if (id) {
    return Response.json(enLaBase.filter((e) => e.id === id))
  }
  const rango = parametros.getAll('dia')
  const desde = rango.find((r) => r.startsWith('gte.'))?.slice(4) ?? ''
  const hasta = rango.find((r) => r.startsWith('lte.'))?.slice(4) ?? '9999'
  return Response.json(enLaBase.filter((e) => e.dia >= desde && e.dia <= hasta))
}

const PANTALLAS = (dia: string) => [
  { path: '/', element: <EventosDelDia dia={dia} hoy={HOY} /> },
  { path: '/semana', element: <p>la semana</p> },
  { path: '/eventos/nuevo', element: <PaginaEditarEvento /> },
  { path: '/eventos/:id', element: <PaginaDeEvento /> },
  { path: '/eventos/:id/editar', element: <PaginaEditarEvento /> },
]
const abrir = (ruta: string, dia = HOY) => montar(PANTALLAS(dia), ruta, [])
const boton = (name: string | RegExp) => screen.getByRole('button', { name })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 2, 10, 14, 20))
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.scrollIntoView ??= () => {}
  enLaBase = []
  responder.mockReset()
  responder.mockImplementation(basePorDefecto)
})
afterEach(() => {
  toast.dismiss()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('en la pantalla del día', () => {
  const DELATA = /cita|íntim|deseo|alcohol|ajo|secreto|reunión|encuentro/i
  /** Lo que se ve y lo que lee un lector de pantalla con todo plegado. */
  function dePasada(): string {
    const copia = document.body.cloneNode(true) as HTMLElement
    copia.querySelectorAll('details > :not(summary)').forEach((e) => e.remove())
    return copia.innerHTML
  }

  it('la marca es la misma para todos los tipos y no deja ver nada del evento', async () => {
    enLaBase = [
      eventoDeEjemplo('e1', HOY, 'intimo', {
        nombre: 'Secreto',
        criterios: ['sin ajo'],
        hora: '23:00',
      }),
      eventoDeEjemplo('e2', HOY, 'reunion', { hora: '20:00' }),
      eventoDeEjemplo('e3', AYER, 'cita', { nombre: 'Secreto dos' }),
    ]
    abrir('/')
    expect(await screen.findByRole('link', { name: 'Evento 1' })).toHaveAttribute(
      'href',
      '/eventos/e2'
    )
    expect(screen.getByRole('link', { name: 'Evento 2' })).toHaveAttribute('href', '/eventos/e1')
    expect(screen.getByRole('link', { name: /¿Cómo salió\?.*Evento · ayer/ })).toBeVisible()
    expect(dePasada()).not.toMatch(DELATA)
  })

  it('las ideas están plegadas, suman las de mañana y dejan afuera lo que ya pasó', async () => {
    enLaBase = [
      eventoDeEjemplo('e1', HOY, 'entrenamiento', { hora: '08:00' }),
      eventoDeEjemplo('e2', '2026-03-11', 'exigente'),
    ]
    const { usuario } = abrir('/')
    const ideas = await screen.findByText('Ideas para hoy')
    const cafe = screen.getByText(/último café temprano/)
    expect(cafe).not.toBeVisible()
    await usuario.click(ideas)
    expect(cafe).toBeVisible()
    expect(screen.queryByText(/Antes de entrenar/)).toBeNull()
    expect(screen.getAllByText(/no un consejo médico/)).toHaveLength(1)
  })

  it('pregunta solo por lo que pasó hace hasta una semana y no se contestó', async () => {
    enLaBase = [
      eventoDeEjemplo('justo', '2026-03-03', 'otro'),
      eventoDeEjemplo('contestado', AYER, 'otro', { energia: 3 }),
      eventoDeEjemplo('callado', AYER, 'otro', { sin_respuesta: true }),
      eventoDeEjemplo('recien', HOY, 'otro', { hora: '13:00' }),
    ]
    abrir('/')
    const pedido = await screen.findByRole('link', { name: /¿Cómo salió\?/ })
    expect(pedido).toHaveAttribute('href', '/eventos/justo')
    expect(screen.getByRole('link', { name: 'Evento' })).toHaveAttribute('href', '/eventos/recien')
  })

  it('mirando otro día no pregunta por los demás ni da ideas', async () => {
    enLaBase = [eventoDeEjemplo('e1', HOY, 'cita'), eventoDeEjemplo('e2', '2026-03-08', 'cita')]
    abrir('/', AYER)
    expect(await screen.findByText('No hay ninguno ese día.')).toBeVisible()
    expect(screen.queryByText('Ideas para hoy')).toBeNull()
    expect(screen.getByRole('link', { name: 'Agregar evento' })).toHaveAttribute(
      'href',
      `/eventos/nuevo?dia=${AYER}`
    )
  })

  it('si falla lo dice y se puede reintentar', async () => {
    responder.mockImplementation(falla)
    const { usuario } = abrir('/')
    expect(await screen.findByText('No pudimos traer tus eventos.')).toBeVisible()
    const reintentar = boton('Reintentar')
    await usuario.click(reintentar)
    await waitFor(() => expect(reintentar).toHaveAttribute('aria-busy', 'false'))
    expect(reintentar).toHaveFocus()
    responder.mockImplementation(basePorDefecto)
    await usuario.click(reintentar)
    expect(await screen.findByText('No hay ninguno para hoy.')).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Eventos' })).toHaveFocus()
  })
})

describe('el formulario', () => {
  it('sin tipo no guarda y lleva el foco ahí', async () => {
    const { usuario } = abrir('/eventos/nuevo')
    expect(screen.getByLabelText('Día')).toHaveValue(HOY)
    await usuario.click(boton('Guardar evento'))
    expect(await screen.findByText('Elegí qué es.')).toBeVisible()
    expect(screen.getByRole('radiogroup')).toContainElement(document.activeElement as HTMLElement)
    expect(escrituras()).toEqual([])
  })

  it('guarda un día futuro con sus criterios, también el que quedó escrito, y no lo nombra afuera', async () => {
    const { usuario, router } = abrir('/eventos/nuevo?dia=2026-03-20')
    await usuario.click(screen.getByRole('radio', { name: 'Noche íntima' }))
    expect(screen.getByText(/porción moderada/)).toBeVisible()
    const criterio = screen.getByLabelText('Criterio (opcional)')
    await usuario.type(criterio, 'Liviano{Enter}')
    await usuario.type(criterio, 'liviano{Enter}')
    await usuario.type(criterio, 'sin ajo')
    expect(escrituras()).toEqual([])
    await usuario.click(boton('Guardar evento'))
    expect(await screen.findByRole('heading', { level: 1, name: 'Noche íntima' })).toBeVisible()
    const [{ cuerpo }] = escrituras()
    expect(cuerpo).toMatchObject({
      dia: '2026-03-20',
      hora: null,
      tipo: 'intimo',
      nombre: null,
      criterios: ['Liviano', 'sin ajo'],
    })
    expect(router.state.location.pathname).toBe(`/eventos/${cuerpo.id}`)
    expect(document.title).toBe('Evento · Antojo')
    expect(await screen.findByText('Guardaste el evento.')).toBeInTheDocument()
  })

  it('un día que no sirve en la dirección propone hoy', () => {
    abrir('/eventos/nuevo?dia=2026-02-31')
    expect(screen.getByLabelText('Día')).toHaveValue(HOY)
  })

  it('aclara de qué día es la madrugada', async () => {
    enLaBase = [eventoDeEjemplo('e1', HOY, 'otro', { hora: '01:30' })]
    abrir('/eventos/e1/editar')
    expect(
      await screen.findByText(
        'Es la madrugada del miércoles, 11 de marzo, que cierra el martes, 10 de marzo.'
      )
    ).toBeVisible()
  })

  it('los criterios ya usados están plegados, y tocar uno elegido lo saca sin perder el foco', async () => {
    enLaBase = [eventoDeEjemplo('e1', AYER, 'intimo', { criterios: ['sin ajo'] })]
    const { usuario } = abrir('/eventos/nuevo')
    const usados = await screen.findByRole('list', { name: 'Los que ya usaste', hidden: true })
    expect(usados).not.toBeVisible()
    await usuario.click(screen.getByText('Elegir de los que ya usaste'))
    await usuario.click(within(usados).getByRole('button', { name: 'sin ajo' }))
    const elegido = within(screen.getByRole('list', { name: 'Los de este evento' })).getByRole(
      'button',
      { name: 'sin ajo', pressed: true }
    )
    await usuario.click(elegido)
    expect(elegido).toHaveAttribute('aria-pressed', 'false')
    expect(elegido).toHaveFocus()
  })

  it('si falla, lo escrito sigue y reintentar usa el mismo id', async () => {
    const { usuario } = abrir('/eventos/nuevo')
    responder.mockImplementation((p) => (p.metodo === 'POST' ? falla() : basePorDefecto(p)))
    await usuario.click(screen.getByRole('radio', { name: 'Reunión' }))
    await usuario.type(screen.getByLabelText('Nombre (opcional)'), 'Inventada')
    await usuario.click(boton('Guardar evento'))
    expect(await screen.findByText(/No se pudo guardar/)).toBeVisible()
    expect(screen.getByLabelText('Nombre (opcional)')).toHaveValue('Inventada')
    responder.mockImplementation(basePorDefecto)
    await usuario.click(boton('Guardar evento'))
    await screen.findByRole('heading', { level: 1, name: 'Inventada' })
    const [uno, otro] = escrituras()
    expect(otro.cuerpo.id).toBe(uno.cuerpo.id)
  })

  it('avisa antes de salir con cambios', async () => {
    const { usuario } = abrir('/eventos/nuevo')
    await usuario.type(screen.getByLabelText('Criterio (opcional)'), 'algo')
    await usuario.click(screen.getByRole('link', { name: 'Salir' }))
    const dialogo = within(await screen.findByRole('alertdialog'))
    await usuario.click(dialogo.getByRole('button', { name: 'Descartar' }))
    expect(await screen.findByText('otra pantalla')).toBeVisible()
  })

  it('cambiar a un tipo sin encuentro avisa que esa respuesta se borra', async () => {
    enLaBase = [eventoDeEjemplo('e1', AYER, 'cita', { encuentro: 4 })]
    const { usuario } = abrir('/eventos/e1/editar')
    await usuario.click(await screen.findByRole('radio', { name: 'Reunión' }))
    expect(screen.getByText(/se borra lo que habías contestado/)).toBeVisible()
    await usuario.click(boton('Guardar cambios'))
    await waitFor(() => expect(escrituras()[0]?.cuerpo).toMatchObject({ encuentro: null }))
  })
})

describe('pasar a otro día uno que ya se contestó', () => {
  const SE_BORRA = /al guardar se borra lo que habías contestado/
  const editarElDia = async (dia: string) => {
    const { usuario } = abrir('/eventos/e1/editar')
    const campo = await screen.findByLabelText('Día')
    expect(screen.queryByText(SE_BORRA)).toBeNull()
    await usuario.clear(campo)
    await usuario.type(campo, dia)
    return usuario
  }
  const guardado = async () => {
    await waitFor(() => expect(escrituras()).toHaveLength(1))
    return escrituras()[0].cuerpo
  }

  it('a uno que no llegó: vuelve a preguntar, y avisa que lo contestado se borra', async () => {
    enLaBase = [eventoDeEjemplo('e1', AYER, 'cita', { salio: 4, comentario: 'Bien' })]
    const usuario = await editarElDia('2026-03-13')
    expect(screen.getByText(SE_BORRA)).toBeVisible()
    await usuario.click(boton('Guardar cambios'))
    expect(await guardado()).toMatchObject({
      dia: '2026-03-13',
      salio: null,
      energia: null,
      digestion: null,
      deseo: null,
      encuentro: null,
      comentario: null,
      sin_respuesta: false,
    })
  })

  it('con «prefiero no contestar» no hay nada que avisar, y vuelve a preguntar', async () => {
    enLaBase = [eventoDeEjemplo('e1', AYER, 'cita', { sin_respuesta: true })]
    const usuario = await editarElDia('2026-03-13')
    expect(screen.queryByText(SE_BORRA)).toBeNull()
    await usuario.click(boton('Guardar cambios'))
    expect(await guardado()).toMatchObject({ sin_respuesta: false })
  })

  it('a otro que también pasó: es una corrección, y no toca lo contestado', async () => {
    enLaBase = [eventoDeEjemplo('e1', AYER, 'cita', { salio: 4 })]
    const usuario = await editarElDia('2026-03-08')
    expect(screen.queryByText(SE_BORRA)).toBeNull()
    await usuario.click(boton('Guardar cambios'))
    const cuerpo = await guardado()
    expect(cuerpo).not.toHaveProperty('salio')
    expect(cuerpo).not.toHaveProperty('sin_respuesta')
  })
})

describe('editar uno que cambió en otro dispositivo', () => {
  it('arranca de lo que hay ahora, no de lo que estaba en la caché', async () => {
    enLaBase = [eventoDeEjemplo('e1', '2026-03-12', 'cita', { nombre: 'Salida' })]
    const { usuario } = abrir('/eventos/e1')
    await screen.findByRole('heading', { level: 1, name: 'Salida' })
    enLaBase = [{ ...enLaBase[0], nombre: 'Salida cambiada' }]
    await usuario.click(screen.getByRole('link', { name: 'Editar' }))
    expect(await screen.findByLabelText('Nombre (opcional)')).toHaveValue('Salida cambiada')
  })

  it('si se borró, guardar lo dice y no lo crea de nuevo', async () => {
    enLaBase = [eventoDeEjemplo('e1', '2026-03-12', 'cita')]
    const { usuario } = abrir('/eventos/e1/editar')
    await usuario.type(await screen.findByLabelText('Nombre (opcional)'), 'Otra')
    enLaBase = []
    await usuario.click(boton('Guardar cambios'))
    expect(await screen.findByText(/ya no está\. Puede haberse borrado/)).toBeVisible()
    expect(screen.getByLabelText('Nombre (opcional)')).toHaveValue('Otra')
    expect(enLaBase).toEqual([])
  })
})

describe('un evento', () => {
  it('por venir: criterios, ideas y planear para él, sin preguntar cómo salió', async () => {
    enLaBase = [
      eventoDeEjemplo('e1', '2026-03-12', 'cita', {
        nombre: 'Salida',
        hora: '21:00',
        criterios: ['sin ajo'],
      }),
    ]
    const { usuario } = abrir('/eventos/e1')
    expect(await screen.findByRole('heading', { level: 1, name: 'Salida' })).toBeVisible()
    expect(screen.getByText('Cita · Jueves, 12 de marzo · 21:00')).toBeVisible()
    expect(screen.getByText('sin ajo')).toBeVisible()
    expect(screen.queryByText('¿Cómo salió?')).toBeNull()
    expect(screen.queryByText('Comido')).toBeNull()
    await usuario.click(boton('Planear una comida'))
    expect(screen.getByText('planear 2026-03-12 cena e1')).toBeVisible()
  })

  it('pasado: se contesta de a un dato, y el encuentro solo si corresponde', async () => {
    enLaBase = [eventoDeEjemplo('e1', AYER, 'reunion')]
    const { usuario } = abrir('/eventos/e1')
    const energia = within(await screen.findByRole('radiogroup', { name: 'Energía' }))
    expect(screen.queryByRole('radiogroup', { name: 'Calidad del encuentro' })).toBeNull()
    await usuario.click(energia.getByRole('radio', { name: '4' }))
    await waitFor(() => expect(escrituras().map((p) => p.cuerpo)).toEqual([{ energia: 4 }]))
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Prefiero no contestar' })).toBeNull()
    )
  })

  it('en una cita pregunta por el encuentro', async () => {
    enLaBase = [eventoDeEjemplo('e1', AYER, 'cita')]
    abrir('/eventos/e1')
    expect(await screen.findByRole('radiogroup', { name: 'Calidad del encuentro' })).toBeVisible()
  })

  it('«prefiero no contestar» se deshace, y el foco no se pierde', async () => {
    enLaBase = [eventoDeEjemplo('e1', AYER, 'cita')]
    const { usuario } = abrir('/eventos/e1')
    await usuario.click(await screen.findByRole('button', { name: 'Prefiero no contestar' }))
    expect(screen.getByRole('heading', { name: '¿Cómo salió?' })).toHaveFocus()
    expect(screen.queryByRole('radiogroup', { name: 'Deseo' })).toBeNull()
    await usuario.click(boton('Contestar igual'))
    expect(screen.getByRole('radiogroup', { name: 'Deseo' })).toBeVisible()
    await waitFor(() =>
      expect(escrituras().map((p) => p.cuerpo)).toEqual([
        { sin_respuesta: true },
        { sin_respuesta: false },
      ])
    )
  })

  it('si una respuesta no se guarda, el aviso no dice cuál', async () => {
    enLaBase = [eventoDeEjemplo('e1', AYER, 'intimo')]
    responder.mockImplementation((p) => (p.metodo === 'PATCH' ? falla() : basePorDefecto(p)))
    const { usuario } = abrir('/eventos/e1')
    const deseo = within(await screen.findByRole('radiogroup', { name: 'Deseo' }))
    await usuario.click(deseo.getByRole('radio', { name: '2' }))
    expect(await screen.findByText(/No se pudo guardar esa respuesta/)).toBeInTheDocument()
    expect(deseo.getByRole('radio', { name: '2' })).not.toBeChecked()
  })

  it('se borra con confirmación y vuelve a su día', async () => {
    enLaBase = [eventoDeEjemplo('e1', '2026-03-12', 'cita', { nombre: 'Salida' })]
    const { usuario, router } = abrir('/eventos/e1')
    await usuario.click(await screen.findByRole('button', { name: 'Más acciones' }))
    await usuario.click(await screen.findByRole('menuitem', { name: 'Borrar' }))
    const dialogo = within(await screen.findByRole('alertdialog'))
    await usuario.click(dialogo.getByRole('button', { name: 'Borrar' }))
    expect(await screen.findByText('Borraste el evento.')).toBeInTheDocument()
    expect(router.createHref(router.state.location)).toBe('/semana?desde=2026-03-12')
    expect(enLaBase).toEqual([])
  })

  it('uno que no existe lo dice y no ofrece reintentar', async () => {
    abrir('/eventos/e9')
    expect(await screen.findByText('Este evento no está')).toBeVisible()
    expect(screen.queryByRole('button', { name: /reintentar/i })).toBeNull()
  })
})
