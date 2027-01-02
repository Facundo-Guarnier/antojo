import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from '@/components/ui/sonner'
import type { Planeada } from '@/datos/plan'
import type { Registro } from '@/datos/registros'
import { escribirLoQueQueda } from '@/paginas/cocina/porciones'
import Hoy from '@/paginas/Hoy'
import {
  COMIDAS,
  datosDeHoy,
  planeadaDeEjemplo,
  RECETA,
  registroDeEjemplo,
  tandaDeEjemplo,
  tandaPlaneada,
} from '@/stories/hoy/_ejemplos'
import { montar } from '../comidas/_montar'

interface Pedido {
  metodo: string
  tabla: string
  cuerpo: any // eslint-disable-line @typescript-eslint/no-explicit-any
}
const { pedir } = vi.hoisted(() => ({ pedir: vi.fn<(p: Pedido) => Response | undefined>() }))
vi.mock('@/lib/supabase', async () => {
  const { createClient } = await import('@supabase/supabase-js')
  return {
    supabase: createClient('http://base.prueba', 'clave', {
      db: { schema: 'antojo' },
      auth: { persistSession: false },
      global: {
        fetch: async (url, o) => {
          const p: Pedido = {
            metodo: o?.method ?? 'GET',
            tabla: new URL(String(url)).pathname.split('/').pop() ?? '',
            cuerpo: o?.body ? JSON.parse(String(o.body)) : undefined,
          }
          const propia = pedir(p)
          if (propia) return propia
          if (p.metodo === 'GET') return Response.json([])
          return Response.json({ id: p.cuerpo.p?.id, dia: '2026-03-10', repetido: false })
        },
      },
    }),
  }
})

const HOY = '2026-03-10'
const SOBRA = tandaDeEjemplo('2026-03-09')
const pedidos = (tabla: string) =>
  pedir.mock.calls.map(([p]) => p).filter((p) => p.tabla === tabla && p.metodo === 'POST')
const boton = (name: string | RegExp) => screen.getByRole('button', { name })
const hojaAbierta = async () => within(await screen.findByRole('dialog'))

function abrir(cambios: Parameters<typeof datosDeHoy>[1] = {}) {
  const m = montar(
    [{ path: '/', element: <Hoy /> }],
    '/',
    datosDeHoy(HOY, { comidas: [...COMIDAS, RECETA], tandas: [SOBRA], ...cambios })
  )
  return m.usuario
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 2, 10, 14, 20))
  pedir.mockReset()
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

describe('«Lo de siempre»', () => {
  const registrarAlgo = async (usuario: ReturnType<typeof abrir>) => {
    await usuario.click(screen.getAllByRole('button', { name: 'Registrar' })[0])
    return hojaAbierta()
  }

  it('una sobra se registra con un toque y descuenta de su tanda', async () => {
    const usuario = abrir({ registros: [] })
    const hoja = await registrarAlgo(usuario)
    const heladera = within(hoja.getByRole('region', { name: 'En la heladera' }))
    await usuario.click(heladera.getByRole('button', { name: /^Locro inventado/ }))
    await waitFor(() => expect(pedidos('registrar_comida')).toHaveLength(1))
    const { p } = pedidos('registrar_comida')[0].cuerpo
    expect(p).toMatchObject({ tanda_id: SOBRA.id, porciones: 1, momento: 'almuerzo' })
    expect(p).not.toHaveProperty('items')
  })
  it('más de las que quedan no se registran', async () => {
    const usuario = abrir({ registros: [] })
    const hoja = await registrarAlgo(usuario)
    const cuantas = hoja.getByRole('textbox', { name: 'Porciones de la heladera' })
    await usuario.clear(cuantas)
    await usuario.type(cuantas, '4')
    await usuario.click(
      within(hoja.getByRole('region', { name: 'En la heladera' })).getByRole('button')
    )
    expect(hoja.getByText('No alcanza: quedan 3 porciones.')).toBeVisible()
    expect(pedidos('registrar_comida')).toHaveLength(0)
  })
  it('primero se elige cuántas, y si queda menos de una se dice cuánto se registra', async () => {
    const media = tandaDeEjemplo('2026-03-09', { quedan: 0.5, reservadas: 0 })
    const usuario = abrir({ registros: [], tandas: [media] })
    const hoja = await registrarAlgo(usuario)
    const cuantas = hoja.getByRole('textbox', { name: 'Porciones de la heladera' })
    const sobra = within(hoja.getByRole('region', { name: 'En la heladera' })).getByRole('button')
    expect(cuantas.compareDocumentPosition(sobra)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(sobra).toHaveTextContent('Se registra media porción')
    await usuario.click(sobra)
    await waitFor(() => expect(pedidos('registrar_comida')).toHaveLength(1))
    expect(pedidos('registrar_comida')[0].cuerpo.p).toMatchObject({ porciones: 0.5 })
  })
  it('una receta va aparte de las habituales, y se registra una porción', async () => {
    const usuario = abrir({ registros: [], tandas: [] })
    const hoja = await registrarAlgo(usuario)
    expect(
      within(hoja.getByRole('region', { name: 'Habituales' })).queryByText(RECETA.nombre)
    ).toBeNull()
    const recetas = within(hoja.getByRole('region', { name: 'Recetas: una porción' }))
    await usuario.click(recetas.getByRole('button', { name: /^Locro/ }))
    await waitFor(() => expect(pedidos('registrar_comida')).toHaveLength(1))
    expect(pedidos('registrar_comida')[0].cuerpo.p.items).toMatchObject([
      { gramos: 100, cantidad: 0.25 },
      { gramos: 150, cantidad: 0.25 },
    ])
  })
})

describe('una planeada ya cocinada', () => {
  const planeada = (cambios: Partial<Planeada> = {}) =>
    planeadaDeEjemplo(HOY, 'cena', {
      comida: RECETA,
      tanda: tandaPlaneada('2026-03-09'),
      porciones: 2,
      ...cambios,
    })

  it('dice que lo está y descuenta de la tanda', async () => {
    const usuario = abrir({ plan: [planeada()] })
    expect(screen.getByText(/2 porciones · ya cocinada/)).toBeVisible()
    expect(screen.queryByRole('button', { name: /^Cociné esto/ })).toBeNull()
    await usuario.click(boton('Comí esto: Locro inventado'))
    await waitFor(() => expect(pedidos('registrar_comida')).toHaveLength(1))
    expect(pedidos('registrar_comida')[0].cuerpo.p).toMatchObject({
      tanda_id: 't-locro',
      porciones: 2,
      plan_id: 'p-cena',
    })
  })
  it('si no alcanza lo que queda, avisa y se puede registrar igual', async () => {
    pedir.mockImplementation((p) =>
      p.tabla === 'registrar_comida' && p.cuerpo.p.tanda_id
        ? Response.json({ code: 'P0001', message: 'sin_porciones' }, { status: 400 })
        : undefined
    )
    const usuario = abrir({ plan: [planeada()] })
    await usuario.click(boton('Comí esto: Locro inventado'))
    expect(await screen.findByText(/ya no alcanza lo que queda en la heladera/)).toBeVisible()
    await usuario.click(boton('Registrar igual'))
    await waitFor(() => expect(pedidos('registrar_comida')).toHaveLength(2))
    const { p } = pedidos('registrar_comida')[1].cuerpo
    expect(p).toMatchObject({ plan_id: 'p-cena', items: [{ gramos: 200 }, { gramos: 300 }] })
    expect(p).not.toHaveProperty('tanda_id')
  })
  describe('«Comí otra cantidad»', () => {
    async function comerUna(usuario: ReturnType<typeof abrir>) {
      await usuario.click(boton('Comí otra cantidad: Locro inventado'))
      const hoja = await hojaAbierta()
      const cuantas = hoja.getByRole('textbox', { name: 'Cuántas porciones' })
      expect(cuantas).toHaveValue('2')
      await usuario.clear(cuantas)
      await usuario.type(cuantas, '1')
      await usuario.click(hoja.getByRole('button', { name: 'Registrar' }))
    }

    it('registra esas porciones de la sobra y resuelve la planeada', async () => {
      const usuario = abrir({ plan: [planeada()] })
      await comerUna(usuario)
      await waitFor(() => expect(pedidos('registrar_comida')).toHaveLength(1))
      expect(pedidos('registrar_comida')[0].cuerpo.p).toMatchObject({
        tanda_id: 't-locro',
        porciones: 1,
        plan_id: 'p-cena',
      })
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    })
    it('de una receta sin cocinar, ajusta los alimentos', async () => {
      const usuario = abrir({ plan: [planeada({ tanda: null, tanda_id: null })] })
      await comerUna(usuario)
      await waitFor(() => expect(pedidos('registrar_comida')).toHaveLength(1))
      expect(pedidos('registrar_comida')[0].cuerpo.p).toMatchObject({
        plan_id: 'p-cena',
        items: [{ gramos: 100 }, { gramos: 150 }],
      })
    })
    it('después de un fallo con otra cantidad no repite aquel intento', async () => {
      pedir.mockImplementation((p) => {
        if (p.tabla === 'plan') return Response.json([{ ...planeada(), registros: [] }])
        if (p.tabla === 'registrar_comida' && p.cuerpo.p.porciones === 2) {
          return Response.json({ code: '42501', message: 'x' }, { status: 403 })
        }
      })
      const usuario = abrir({ plan: [planeada()] })
      await usuario.click(boton('Comí esto: Locro inventado'))
      await screen.findByText(/^No se pudo registrar/)
      await comerUna(usuario)
      await waitFor(() => expect(pedidos('registrar_comida')).toHaveLength(2))
      const [primero, segundo] = pedidos('registrar_comida').map((p) => p.cuerpo.p.id)
      expect(segundo).not.toBe(primero)
    })
    it('más de las que quedan no se registran', async () => {
      const usuario = abrir({ plan: [planeada()] })
      await usuario.click(boton('Comí otra cantidad: Locro inventado'))
      const hoja = await hojaAbierta()
      const cuantas = hoja.getByRole('textbox', { name: 'Cuántas porciones' })
      await usuario.clear(cuantas)
      await usuario.type(cuantas, '4')
      await usuario.click(hoja.getByRole('button', { name: 'Registrar' }))
      expect(hoja.getByText('No alcanza: quedan 3 porciones.')).toBeVisible()
      expect(pedidos('registrar_comida')).toHaveLength(0)
    })
    it('una habitual no la ofrece', () => {
      abrir({ plan: [planeadaDeEjemplo(HOY, 'cena', { comida: COMIDAS[2] })] })
      expect(screen.queryByRole('button', { name: /^Comí otra cantidad/ })).toBeNull()
    })
  })
  it('una receta sin cocinar ofrece «Cociné esto», con esa planeada marcada', async () => {
    const sinCocinar = planeada({ tanda: null })
    pedir.mockImplementation((p) => {
      if (p.tabla === 'plan') return Response.json([{ ...sinCocinar, registros: [] }])
      if (p.tabla === 'cocinar') {
        return Response.json({ id: p.cuerpo.p.id, repetido: false, planeadas: 1 })
      }
    })
    const usuario = abrir({ plan: [sinCocinar] })
    await usuario.click(boton('Cociné esto: Locro inventado'))
    const hoja = await hojaAbierta()
    expect(await hoja.findByRole('switch')).toBeChecked()
    await usuario.click(hoja.getByRole('button', { name: 'Guardar en la heladera' }))
    await waitFor(() => expect(pedidos('cocinar')).toHaveLength(1))
    expect(pedidos('cocinar')[0].cuerpo.p).toMatchObject({ porciones: 4, plan_ids: ['p-cena'] })
  })
})

it.each([
  [1, 'Queda 1 porción'],
  [0.5, 'Queda media porción'],
  [1 / 3, 'Quedan 0,33 porciones'],
  [3, 'Quedan 3 porciones'],
])('lo que queda, con %s', (quedan, texto) => {
  expect(escribirLoQueQueda(quedan)).toBe(texto)
})

describe('editar un registro que salió de una tanda', () => {
  const registro: Registro = registroDeEjemplo(HOY, 'almuerzo', '13:00', 'Locro inventado', {
    comida_id: RECETA.id,
    tanda_id: SOBRA.id,
    tanda_porciones: 1,
    items: tandaPlaneada(HOY).items.map((i, n) => ({ ...i, id: `i${n}`, gramos: i.gramos / 4 })),
  })
  async function editar() {
    const usuario = abrir({ registros: [registro] })
    await usuario.click(boton('Acciones de Locro inventado'))
    await usuario.click(await screen.findByRole('menuitem', { name: 'Editar' }))
    const hoja = await hojaAbierta()
    return { usuario, hoja }
  }

  it('cambia las porciones sin mandar los alimentos', async () => {
    const { usuario, hoja } = await editar()
    await usuario.click(hoja.getByRole('button', { name: 'Más: Cuántas porciones' }))
    expect(hoja.getByText(/se recalculan los alimentos/)).toBeVisible()
    await usuario.click(hoja.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(pedidos('reemplazar_registro')).toHaveLength(1))
    const { p, p_viejos } = pedidos('reemplazar_registro')[0].cuerpo
    expect(p_viejos).toEqual([registro.id])
    expect(p).toMatchObject({ tanda_id: SOBRA.id, porciones: 1.5 })
    expect(p).not.toHaveProperty('items')
  })
  it('puede usar las suyas y las que quedan, no más', async () => {
    const { usuario, hoja } = await editar()
    const cuantas = hoja.getByRole('textbox', { name: 'Cuántas porciones' })
    await usuario.clear(cuantas)
    await usuario.type(cuantas, '4')
    expect(hoja.queryByText(/No alcanza/)).toBeNull()
    await usuario.clear(cuantas)
    await usuario.type(cuantas, '5')
    expect(hoja.getByText(/No alcanza/)).toBeVisible()
    await usuario.click(hoja.getByRole('button', { name: 'Guardar' }))
    expect(pedidos('reemplazar_registro')).toHaveLength(0)
  })
  it('si se editan los alimentos, va como siempre', async () => {
    const { usuario, hoja } = await editar()
    await usuario.click(hoja.getAllByRole('button', { name: /^Quitar/ })[0])
    expect(hoja.getByText(/De la heladera sigue descontado/)).toBeVisible()
    await usuario.click(hoja.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(pedidos('reemplazar_registro')).toHaveLength(1))
    const { p } = pedidos('reemplazar_registro')[0].cuerpo
    expect(p.items).toHaveLength(1)
    expect(p).not.toHaveProperty('tanda_id')
  })
})
