import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from '@/components/ui/sonner'
import { claves } from '@/datos/claves'
import type { Planeada } from '@/datos/plan'
import { diaDeHoy, sumarDias } from '@/lib/dia'
import Comidas from '@/paginas/Comidas'
import PaginaDeComida from '@/paginas/comidas/habituales/PaginaDeComida'
import { ALIMENTOS, COMIDAS, RECETA } from '@/stories/paginas/_comidasDeEjemplo'
import { tandaDeEjemplo } from '@/stories/hoy/_ejemplos'
import { planeadaDeEjemplo } from '@/stories/semana/_ejemplos'
import { CON_NUMEROS, montar } from './_montar'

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
        fetch: async (url, o) =>
          responder({
            metodo: o?.method ?? 'GET',
            tabla: new URL(String(url)).pathname.split('/').pop() ?? '',
            cuerpo: o?.body ? JSON.parse(String(o.body)) : undefined,
          }),
      },
    }),
  }
})

const TODAS = [...COMIDAS, RECETA]
const HOY = diaDeHoy()
const SOBRA = tandaDeEjemplo(HOY, { comida_id: RECETA.id })
/** La tanda como la devuelve la base: 4 porciones, una comida y otra planeada. */
const SOBRA_LEIDA = {
  ...SOBRA,
  registros: [{ tanda_porciones: 1 }],
  plan: [{ dia: HOY, porciones: 1, salteada: false, registros: [] }],
}
let plan: Planeada[]

function responder(p: Pedido): Response {
  const propia = pedir(p)
  if (propia) return propia
  if (p.metodo === 'GET') {
    const filas: Record<string, unknown[]> = {
      comidas: TODAS,
      alimentos: ALIMENTOS,
      tandas: [SOBRA_LEIDA],
      plan: plan.map(({ registro, ...resto }) => ({
        ...resto,
        registros: registro ? [registro] : [],
      })),
    }
    return Response.json(filas[p.tabla] ?? [])
  }
  if (p.tabla === 'registrar_comida') {
    return Response.json({ id: p.cuerpo.p.id, dia: HOY, repetido: false })
  }
  if (p.tabla === 'cocinar') {
    return Response.json({ id: p.cuerpo.p.id, repetido: false, planeadas: 0 })
  }
  if (p.tabla === 'guardar_comida') return Response.json(p.cuerpo.p.id)
  return Response.json([{ id: 'x' }])
}

const PANTALLAS = [
  { path: '/comidas', element: <Comidas /> },
  { path: '/comidas/nueva', element: <PaginaDeComida /> },
  { path: '/comidas/:id', element: <PaginaDeComida /> },
]
const TODO: Parameters<typeof montar>[2] = [
  CON_NUMEROS,
  [claves.comidas('u1'), TODAS],
  [claves.alimentos('u1'), ALIMENTOS],
  [claves.tandas('u1'), []],
]
const CON_SOBRA = [...TODO.slice(0, 3), [claves.tandas('u1'), [SOBRA]]] as typeof TODO
const abrir = (ruta: string, datos = TODO) => montar(PANTALLAS, ruta, datos)
const boton = (name: string | RegExp) => screen.getByRole('button', { name })
const campo = (name: string | RegExp) => screen.getByRole('textbox', { name })
const pedidos = (tabla: string, metodo = 'POST') =>
  pedir.mock.calls.map(([p]) => p).filter((p) => p.tabla === tabla && p.metodo === metodo)
const hojaAbierta = async () => within(await screen.findByRole('dialog'))

beforeEach(() => {
  plan = []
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
  vi.unstubAllGlobals()
})

describe('la pestaña', () => {
  it('cada lista muestra lo suyo', async () => {
    const { usuario, router } = abrir('/comidas')
    expect(screen.getByText('Arroz con huevo')).toBeVisible()
    expect(screen.queryByText(RECETA.nombre)).toBeNull()
    await usuario.click(screen.getByRole('tab', { name: 'Recetas' }))
    expect(router.state.location.search).toBe('?pestana=recetas')
    expect(screen.getByText(RECETA.nombre)).toBeVisible()
    expect(screen.queryByText('Arroz con huevo')).toBeNull()
  })
  it('sin nada cocinado no hay heladera', () => {
    abrir('/comidas?pestana=recetas')
    expect(screen.queryByText('En la heladera')).toBeNull()
  })
})

describe('ver una receta', () => {
  it('se lee sin campos, con la preparación entera', () => {
    abrir('/comidas/r1')
    expect(screen.queryAllByRole('textbox')).toEqual([])
    const ingredientes = within(screen.getByRole('region', { name: 'Ingredientes' }))
    expect(ingredientes.getAllByRole('listitem')).toHaveLength(2)
    expect(screen.getByText(/Cortar la carne en cubos/)).toHaveClass('whitespace-pre-wrap')
    expect(screen.getByText(/Rinde 4 porciones/)).toBeVisible()
    expect(screen.getByRole('region', { name: 'Total por porción' })).toBeVisible()
  })
  it('con los números ocultos, las cantidades para cocinar se ven igual', () => {
    abrir('/comidas/r1', TODO.slice(1))
    expect(screen.queryByText(/kcal/)).toBeNull()
    expect(
      within(screen.getByRole('region', { name: 'Ingredientes' })).getAllByText(/\d g/)
    ).toHaveLength(2)
  })
})

describe('el formulario', () => {
  it('pide cuántas porciones rinde, y guarda la receta con su preparación', async () => {
    const { usuario, router } = abrir('/comidas/r1?editar=1')
    await usuario.clear(await screen.findByRole('textbox', { name: /rinde/ }))
    await usuario.click(boton('Guardar cambios'))
    expect(screen.getByText(/Poné cuántas porciones salen/)).toBeVisible()
    expect(pedidos('guardar_comida')).toHaveLength(0)
    await usuario.type(campo(/rinde/), '5')
    await usuario.type(campo(/Preparación/), ' Servir.')
    await usuario.click(boton('Guardar cambios'))
    await waitFor(() => expect(router.state.location.search).toBe(''))
    expect(router.state.location.pathname).toBe('/comidas/r1')
    expect(pedidos('guardar_comida')[0].cuerpo.p).toMatchObject({
      rinde: 5,
      preparacion: `${RECETA.preparacion} Servir.`,
    })
  })
  it('una habitual pasa a receta sin perder los ingredientes', async () => {
    const { usuario } = abrir('/comidas/c1')
    await usuario.click(await screen.findByRole('radio', { name: /Receta/ }))
    await usuario.type(campo(/rinde/), '2')
    await usuario.click(boton('Guardar cambios'))
    await waitFor(() => expect(pedidos('guardar_comida')).toHaveLength(1))
    const { p } = pedidos('guardar_comida')[0].cuerpo
    expect(p).toMatchObject({ rinde: 2, preparacion: null })
    expect(p.ingredientes).toHaveLength(2)
  })
  it('y al revés: queda la preparación por si vuelve', async () => {
    const { usuario, router } = abrir('/comidas/r1?editar=1')
    await usuario.click(await screen.findByRole('radio', { name: /Habitual/ }))
    await usuario.click(boton('Guardar cambios'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/comidas'))
    const { p } = pedidos('guardar_comida')[0].cuerpo
    expect(p).toMatchObject({ rinde: null, preparacion: RECETA.preparacion })
    expect(p.ingredientes).toHaveLength(2)
  })
  it('una nueva desde Recetas arranca como receta', () => {
    abrir('/comidas/nueva?tipo=receta')
    expect(screen.getByRole('radio', { name: /Receta/ })).toBeChecked()
    expect(campo(/rinde/)).toHaveValue('')
  })
})

describe('«Cociné esto»', () => {
  const abrirHoja = async (usuario: ReturnType<typeof abrir>['usuario']) => {
    await usuario.click(screen.getAllByRole('button', { name: 'Cociné esto' })[0])
    return hojaAbierta()
  }

  it('propone las porciones y marca lo ya planeado que alcanza', async () => {
    plan = [
      planeadaDeEjemplo('p1', HOY, 'cena', { comida: RECETA }),
      planeadaDeEjemplo('p2', sumarDias(HOY, 1), 'cena', { comida: RECETA, porciones: 2 }),
      planeadaDeEjemplo('p3', sumarDias(HOY, 2), 'cena', { comida: RECETA }),
    ]
    const { usuario } = abrir('/comidas/r1')
    const hoja = await abrirHoja(usuario)
    await usuario.click(hoja.getByRole('radio', { name: 'Media receta' }))
    expect(hoja.getByRole('textbox', { name: 'Cuántas porciones salieron' })).toHaveValue('2')
    await hoja.findByText(/Ya lo tenías planeado/)
    await usuario.click(hoja.getByRole('button', { name: 'Guardar en la heladera' }))
    await waitFor(() => expect(pedidos('cocinar')).toHaveLength(1))
    expect(pedidos('cocinar')[0].cuerpo.p).toMatchObject({
      comida_id: 'r1',
      cocinada_el: HOY,
      veces: 0.5,
      porciones: 2,
      plan_ids: ['p1', 'p3'],
    })
    expect(await screen.findByText(/En la heladera: 2 porciones/)).toBeVisible()
  })
  it('«Otra» sin escribir cuántas marca el campo y lo enfoca', async () => {
    const { usuario } = abrir('/comidas/r1')
    const hoja = await abrirHoja(usuario)
    await usuario.click(hoja.getByRole('radio', { name: 'Otra cantidad' }))
    const otra = hoja.getByRole('textbox', { name: 'Cuántas' })
    expect(otra).toBeValid()
    await usuario.click(hoja.getByRole('button', { name: 'Guardar en la heladera' }))
    expect(otra).toBeInvalid()
    expect(otra).toHaveAccessibleDescription('Poné cuántas, por ejemplo 1,5.')
    expect(otra).toHaveFocus()
    expect(pedidos('cocinar')).toHaveLength(0)
  })
  it('mientras espera, el botón no se deshabilita (perdería el foco) ni guarda', async () => {
    pedir.mockImplementation((p) =>
      p.tabla === 'plan' ? (new Promise(() => {}) as unknown as Response) : undefined
    )
    const { usuario } = abrir('/comidas/r1')
    const hoja = await abrirHoja(usuario)
    const guardar = hoja.getByRole('button', { name: /Un momento/ })
    expect(guardar).toBeEnabled()
    expect(guardar).toHaveAttribute('aria-disabled', 'true')
    await usuario.click(guardar)
    expect(pedidos('cocinar')).toHaveLength(0)
  })
  it('se puede corregir cuántas salieron y desmarcar una planeada', async () => {
    plan = [planeadaDeEjemplo('p1', HOY, 'cena', { comida: RECETA })]
    const { usuario } = abrir('/comidas/r1')
    const hoja = await abrirHoja(usuario)
    await usuario.click(await hoja.findByRole('switch'))
    await usuario.click(hoja.getByRole('button', { name: 'Más: Cuántas porciones salieron' }))
    await usuario.click(hoja.getByRole('button', { name: 'Guardar en la heladera' }))
    await waitFor(() => expect(pedidos('cocinar')).toHaveLength(1))
    expect(pedidos('cocinar')[0].cuerpo.p).toMatchObject({ veces: 1, porciones: 4.5, plan_ids: [] })
  })
})

describe('en la heladera', () => {
  const abrirMenu = async (usuario: ReturnType<typeof abrir>['usuario'], opcion: string) => {
    await usuario.click(boton(`Más acciones de ${SOBRA.nombre}`))
    await usuario.click(await screen.findByRole('menuitem', { name: opcion }))
  }

  it('con un toque registra una porción, y un doble toque no registra dos', async () => {
    const { usuario } = abrir('/comidas?pestana=recetas', CON_SOBRA)
    expect(screen.getByText('Quedan 3 porciones · 1 planeada')).toBeVisible()
    expect(screen.getByText('Cocinada hoy')).toBeVisible()
    await usuario.dblClick(boton(`Comí una porción: ${SOBRA.nombre}`))
    expect(await screen.findByText(/^Registraste/)).toBeVisible()
    expect(pedidos('registrar_comida')).toHaveLength(1)
    expect(pedidos('registrar_comida')[0].cuerpo.p).toMatchObject({
      tanda_id: SOBRA.id,
      porciones: 1,
    })
  })
  it('deja elegir cuántas, sin pasarse de lo que queda', async () => {
    const { usuario } = abrir('/comidas?pestana=recetas', CON_SOBRA)
    await abrirMenu(usuario, 'Comí otra cantidad')
    const hoja = await hojaAbierta()
    const cuantas = hoja.getByRole('textbox', { name: 'Cuántas porciones' })
    await usuario.clear(cuantas)
    await usuario.type(cuantas, '5')
    expect(hoja.getByText(/No alcanza/)).toBeVisible()
    await usuario.clear(cuantas)
    await usuario.type(cuantas, '1,5')
    await usuario.click(hoja.getByRole('button', { name: 'Registrar' }))
    await waitFor(() => expect(pedidos('registrar_comida')).toHaveLength(1))
    expect(pedidos('registrar_comida')[0].cuerpo.p).toMatchObject({ porciones: 1.5 })
  })
  it('la planea', async () => {
    const { usuario } = abrir('/comidas?pestana=recetas', CON_SOBRA)
    await usuario.click(boton(`Planear: ${SOBRA.nombre}`))
    await usuario.click((await hojaAbierta()).getByRole('button', { name: 'Planear' }))
    await waitFor(() => expect(pedidos('plan')).toHaveLength(1))
    expect(pedidos('plan')[0].cuerpo).toMatchObject([
      { tanda_id: SOBRA.id, comida_id: RECETA.id, porciones: 1, dia: HOY },
    ])
  })
  it('la ajusta con los totales nuevos', async () => {
    const { usuario } = abrir('/comidas?pestana=recetas', CON_SOBRA)
    await abrirMenu(usuario, 'Ajustar lo que queda')
    const hoja = await hojaAbierta()
    await usuario.click(hoja.getByRole('radio', { name: 'La tiré' }))
    expect(hoja.getByText('Después: quedan 2 porciones.')).toBeVisible()
    await usuario.click(hoja.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(pedidos('tandas', 'PATCH')).toHaveLength(1))
    expect(pedidos('tandas', 'PATCH')[0].cuerpo).toEqual({ descartadas: 1 })
  })
  it('la borra solo si se confirma', async () => {
    const { usuario } = abrir('/comidas?pestana=recetas', CON_SOBRA)
    await abrirMenu(usuario, 'Borrar')
    const dialogo = within(await screen.findByRole('alertdialog'))
    expect(pedidos('tandas', 'DELETE')).toHaveLength(0)
    await usuario.click(dialogo.getByRole('button', { name: 'Borrar' }))
    await waitFor(() => expect(pedidos('tandas', 'DELETE')).toHaveLength(1))
  })
  it('si no se pueden traer, se dice sin tapar las recetas', async () => {
    pedir.mockImplementation((p) =>
      p.tabla === 'tandas'
        ? Response.json({ code: '42501', message: 'x' }, { status: 403 })
        : undefined
    )
    abrir('/comidas?pestana=recetas', TODO.slice(0, 3))
    expect(await screen.findByText('No pudimos traer lo que tenés cocinado.')).toBeVisible()
    expect(screen.getByText(RECETA.nombre)).toBeVisible()
  })
})
