import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from '@/components/ui/sonner'
import type { Planeada } from '@/datos/plan'
import Semana from '@/paginas/Semana'
import { COMIDAS, RECETA, tandaDeEjemplo, tandaPlaneada } from '@/stories/hoy/_ejemplos'
import { datosDeSemana, planeadaDeEjemplo } from '@/stories/semana/_ejemplos'
import { montar } from '../comidas/_montar'

interface Pedido {
  metodo: string
  tabla: string
  cuerpo: any // eslint-disable-line @typescript-eslint/no-explicit-any
}
const { pedir } = vi.hoisted(() => ({ pedir: vi.fn<(p: Pedido) => Response>() }))
vi.mock('@/lib/supabase', async () => {
  const { createClient } = await import('@supabase/supabase-js')
  return {
    supabase: createClient('http://base.prueba', 'clave', {
      db: { schema: 'antojo' },
      auth: { persistSession: false },
      global: {
        fetch: async (url, o) =>
          pedir({
            metodo: o?.method ?? 'GET',
            tabla: new URL(String(url)).pathname.split('/').pop() ?? '',
            cuerpo: o?.body ? JSON.parse(String(o.body)) : undefined,
          }),
      },
    }),
  }
})

/** Martes. */
const HOY = '2026-03-10'
const SOBRA = tandaDeEjemplo('2026-03-09')
/** Cuántas quedan sin comer, según la base. Una está planeada. */
let quedan: number

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 2, 10, 14, 20))
  quedan = 3
  pedir.mockReset()
  pedir.mockImplementation(({ metodo, tabla }) => {
    if (metodo === 'POST') return new Response(null, { status: 201 })
    if (metodo !== 'GET') return Response.json([{ id: 'x' }])
    if (tabla !== 'tandas') return Response.json([])
    const plan = [{ dia: HOY, porciones: 1, salteada: false, registros: [] }]
    return Response.json([{ ...SOBRA, registros: [{ tanda_porciones: 4 - quedan }], plan }])
  })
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

const abrir = (plan: Planeada[] = []) =>
  montar(
    [{ path: '/semana', element: <Semana /> }],
    '/semana',
    datosDeSemana(HOY, { plan, comidas: [...COMIDAS, RECETA], tandas: [SOBRA] })
  ).usuario
type Usuario = ReturnType<typeof abrir>
const martes = () => within(screen.getByRole('region', { name: /^Martes 10/ }))
const hojaAbierta = async () => within(await screen.findByRole('dialog'))
const escritos = (metodo: string) =>
  pedir.mock.calls.map(([p]) => p).filter((p) => p.metodo === metodo && p.tabla === 'plan')
async function elegirEnElMenu(usuario: Usuario, opcion: string) {
  await usuario.click(martes().getByRole('button', { name: `Acciones de ${RECETA.nombre}` }))
  await usuario.click(await screen.findByRole('menuitem', { name: opcion }))
}
const cocinada = (cambios: Partial<Planeada> = {}) =>
  planeadaDeEjemplo('p1', HOY, 'cena', {
    comida: RECETA,
    tanda: tandaPlaneada('2026-03-09'),
    ...cambios,
  })

describe('planear', () => {
  async function abrirRecetas(usuario: Usuario) {
    await usuario.click(martes().getByRole('button', { name: /^Agregar/ }))
    const hoja = await hojaAbierta()
    expect(hoja.queryByRole('button', { name: /^Locro/ })).toBeNull()
    await usuario.click(hoja.getByRole('tab', { name: 'Recetas' }))
    return hoja
  }

  it('una receta, con sus porciones', async () => {
    const usuario = abrir()
    const hoja = await abrirRecetas(usuario)
    await usuario.click(hoja.getByRole('button', { name: 'Más: Cuántas porciones' }))
    const recetas = within(hoja.getByRole('region', { name: 'Para cocinar' }))
    await usuario.click(recetas.getByRole('button', { name: /^Locro/ }))
    await waitFor(() => expect(escritos('POST')).toHaveLength(1))
    expect(escritos('POST')[0].cuerpo).toMatchObject([
      { comida_id: RECETA.id, porciones: 1.5, tanda_id: null },
    ])
  })
  it('una sobra, sin pasarse de lo que queda', async () => {
    const usuario = abrir()
    const hoja = await abrirRecetas(usuario)
    const cuantas = hoja.getByRole('textbox', { name: 'Cuántas porciones' })
    const sobra = within(hoja.getByRole('region', { name: 'En la heladera' })).getByRole('button')
    await usuario.clear(cuantas)
    await usuario.type(cuantas, '4')
    await usuario.click(sobra)
    expect(hoja.getByText('No alcanza: quedan 3 porciones.')).toBeVisible()
    await usuario.clear(cuantas)
    await usuario.type(cuantas, '2')
    await usuario.click(sobra)
    await waitFor(() => expect(escritos('POST')).toHaveLength(1))
    expect(escritos('POST')[0].cuerpo).toMatchObject([
      { comida_id: RECETA.id, porciones: 2, tanda_id: SOBRA.id },
    ])
  })
})

describe('una que sale de una tanda', () => {
  it('lo dice', () => {
    abrir([cocinada({ porciones: 2 })])
    expect(martes().getByText('Planeada · 2 porciones · ya cocinada')).toBeVisible()
  })
  it('duplicada, sigue saliendo de ahí si alcanza', async () => {
    const usuario = abrir([cocinada()])
    await elegirEnElMenu(usuario, 'Duplicar')
    await waitFor(() => expect(escritos('POST')).toHaveLength(1))
    expect(escritos('POST')[0].cuerpo).toMatchObject([{ tanda_id: SOBRA.id, porciones: 1 }])
  })
  it('si no alcanza, la copia queda como la receta', async () => {
    quedan = 1
    const usuario = abrir([cocinada()])
    await elegirEnElMenu(usuario, 'Duplicar')
    await waitFor(() => expect(escritos('POST')).toHaveLength(1))
    expect(escritos('POST')[0].cuerpo).toMatchObject([{ tanda_id: null, comida_id: RECETA.id }])
  })
  it('copiada a tres días con dos libres, solo dos salen de ahí', async () => {
    const usuario = abrir([cocinada()])
    await elegirEnElMenu(usuario, 'Copiar a otro día')
    const hoja = await hojaAbierta()
    for (const dia of [/^Miércoles 11/, /^Jueves 12/, /^Viernes 13/]) {
      await usuario.click(hoja.getByRole('button', { name: dia }))
    }
    await usuario.click(hoja.getByRole('button', { name: 'Copiar' }))
    await waitFor(() => expect(escritos('POST')).toHaveLength(1))
    expect(escritos('POST')[0].cuerpo.map((p: Planeada) => p.tanda_id)).toEqual([
      SOBRA.id,
      SOBRA.id,
      null,
    ])
  })
  it('al cambiar sus porciones sigue saliendo de ahí, y «Deshacer» vuelve a las de antes', async () => {
    const usuario = abrir([cocinada()])
    await elegirEnElMenu(usuario, 'Editar')
    const hoja = await hojaAbierta()
    await usuario.click(hoja.getByRole('button', { name: 'Más: Cuántas porciones' }))
    await usuario.click(
      within(hoja.getByRole('region', { name: 'En la heladera' })).getByRole('button')
    )
    await waitFor(() => expect(escritos('PATCH')).toHaveLength(1))
    expect(escritos('PATCH')[0].cuerpo).toMatchObject({ tanda_id: SOBRA.id, porciones: 1.5 })
    await usuario.click(await screen.findByRole('button', { name: 'Deshacer' }))
    await waitFor(() => expect(escritos('PATCH')).toHaveLength(2))
    expect(escritos('PATCH')[1].cuerpo).toMatchObject({ tanda_id: SOBRA.id, porciones: 1 })
  })
})

describe('editar cuántas porciones', () => {
  const abrirConMenos = async (planeada = cocinada({ porciones: 2 })) => {
    const usuario = abrir([planeada])
    await elegirEnElMenu(usuario, 'Editar')
    const hoja = await hojaAbierta()
    const menos = hoja.getByRole('button', { name: 'Menos: Cuántas porciones' })
    await usuario.click(menos)
    await usuario.click(menos)
    return { usuario, hoja }
  }

  it.each([
    ['una sobra', cocinada({ porciones: 2 }), SOBRA.id],
    ['una receta', cocinada({ porciones: 2, tanda: null, tanda_id: null }), null],
  ])('«Guardar» deja la misma comida con las nuevas: %s', async (_, planeada, tanda_id) => {
    const { usuario, hoja } = await abrirConMenos(planeada)
    await usuario.click(hoja.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(escritos('PATCH')).toHaveLength(1))
    expect(escritos('PATCH')[0].cuerpo).toMatchObject({
      comida_id: RECETA.id,
      tanda_id,
      porciones: 1,
    })
    expect(await screen.findByText('Cambios guardados.')).toBeVisible()
  })
  it('más de las que quedan no se guardan', async () => {
    const { usuario, hoja } = await abrirConMenos()
    const cuantas = hoja.getByRole('textbox', { name: 'Cuántas porciones' })
    await usuario.clear(cuantas)
    await usuario.type(cuantas, '4')
    await usuario.click(hoja.getByRole('button', { name: 'Guardar' }))
    expect(hoja.getByText('No alcanza: quedan 3 porciones.')).toBeVisible()
    expect(escritos('PATCH')).toHaveLength(0)
  })
  it('cerrar sin guardar pregunta, también después de pasar por otra pestaña', async () => {
    const { usuario, hoja } = await abrirConMenos()
    await usuario.click(hoja.getByRole('tab', { name: 'A ojo' }))
    await usuario.click(hoja.getByRole('tab', { name: 'Recetas' }))
    expect(hoja.getByRole('textbox', { name: 'Cuántas porciones' })).toHaveValue('1')
    await usuario.click(hoja.getByRole('button', { name: 'Cerrar' }))
    expect(await screen.findByRole('alertdialog')).toHaveTextContent('¿Salir sin guardar')
  })
})

it('una ya registrada no dice las porciones planeadas: pudieron ser otras', () => {
  const registro = { id: 'r1', nombre: RECETA.nombre, comida_id: RECETA.id, dia: HOY }
  abrir([cocinada({ porciones: 2, registro })])
  expect(martes().getByText('Comida')).toBeVisible()
  expect(martes().queryByText(/porciones/)).toBeNull()
})

it('«Cociné esto» está en una receta que falta cocinar, y no en una habitual', async () => {
  const usuario = abrir([
    planeadaDeEjemplo('p1', HOY, 'cena', { comida: RECETA }),
    planeadaDeEjemplo('p2', HOY, 'almuerzo', { comida: COMIDAS[1] }),
  ])
  await usuario.click(martes().getByRole('button', { name: `Acciones de ${COMIDAS[1].nombre}` }))
  await screen.findByRole('menu')
  expect(screen.queryByRole('menuitem', { name: 'Cociné esto' })).toBeNull()
  await usuario.keyboard('{Escape}')
  await elegirEnElMenu(usuario, 'Cociné esto')
  expect(await screen.findByRole('dialog', { name: `Cociné «${RECETA.nombre}»` })).toBeVisible()
})
