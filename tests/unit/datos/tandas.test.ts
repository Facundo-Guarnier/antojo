import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ErrorDeDatos } from '@/datos/cliente'
import { totalesDeComida, type Comida } from '@/datos/comidas'
import type { Intento } from '@/datos/escritura'
import {
  copiaDe,
  entradaDesdePlan,
  entradaSinTanda,
  totalesDelPlan,
  type Planeada,
} from '@/datos/plan'
import { entradaDesdeComida, registrar, registrarDeNuevo, type Registro } from '@/datos/registros'
import {
  cocinar,
  conLaTandaSiAlcanza,
  contarPorciones,
  copiarAlPlan,
  traerTandas,
  type Tanda,
} from '@/datos/tandas'
import { calcularAjuste } from '@/paginas/cocina/ajuste'
import { lasQueAlcanzan, planeadasDelPlato } from '@/paginas/cocina/planeadasDelPlato'
import {
  describirTanda,
  escribirPorciones,
  leerPorcionesDe,
  unaPorcion,
} from '@/paginas/cocina/porciones'
import { alimentoDeEjemplo } from '@/stories/alimentos/_ejemplos'
import { RECETA, tandaDeEjemplo, tandaPlaneada } from '@/stories/hoy/_ejemplos'
import { planeadaDeEjemplo } from '@/stories/semana/_ejemplos'

interface Pedido {
  metodo: string
  tabla: string
  cuerpo: unknown
}
const { responder } = vi.hoisted(() => ({ responder: vi.fn<(p: Pedido) => Response>() }))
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

const HOY = '2026-03-10'
const intento: Intento = { id: 'i1', en: new Date('2026-03-10T17:00:00Z') }
const registrado = Response.json.bind(Response)
const fallo = (motivo: string) => Response.json({ code: 'P0001', message: motivo }, { status: 400 })

beforeEach(() => responder.mockReset())
afterEach(() => void vi.useRealTimers())

/**
 * Por 100 g, el arroz: 130 kcal y 2,5 g de proteínas; la carne: 200 kcal y 20 g.
 * La receta lleva 400 g y 600 g, y rinde 4: 520 + 1200 = 1720 kcal y 10 + 120 = 130 g en total; 430 kcal y 32,5 g cada una.
 */
const arroz = alimentoDeEjemplo('arroz', 'Arroz inventado', { kcal: 130, proteinas_g: 2.5 })
const carne = alimentoDeEjemplo('carne', 'Carne inventada', { kcal: 200, proteinas_g: 20 })
const ingrediente = (alimento: typeof arroz, gramos: number, cantidad: number) => ({
  ...RECETA.ingredientes[0],
  id: alimento.id,
  alimento_id: alimento.id,
  alimento,
  gramos,
  cantidad,
})
const receta: Comida = {
  ...RECETA,
  rinde: 4,
  ingredientes: [ingrediente(arroz, 400, 2), ingrediente(carne, 600, 1)],
}
const planeada = (cambios: Partial<Planeada> = {}, dia = HOY) =>
  planeadaDeEjemplo('p1', dia, 'cena', { comida: receta, ...cambios })

describe('los totales, con números hechos a mano', () => {
  it('los de una receta son los de una porción', () => {
    const { kcal, proteinas_g } = totalesDeComida(receta)
    expect(kcal.valor).toBe(430)
    expect(proteinas_g.valor).toBe(32.5)
  })
  it('sin rinde, los de todos los ingredientes', () => {
    expect(totalesDeComida({ ...receta, rinde: null }).kcal.valor).toBe(1720)
  })
  it('los del plan siguen a las porciones', () => {
    expect(totalesDelPlan([planeada({ porciones: 1.5 })]).kcal.valor).toBe(645)
    expect(totalesDelPlan([planeada(), planeada({ porciones: 2 })]).kcal.valor).toBe(1290)
  })
  it('con una tanda valen los de lo que se cocinó, aunque la receta haya cambiado', () => {
    const [uno] = tandaPlaneada(HOY).items
    // 900 kcal entre 3 porciones: 300 cada una.
    const tanda = { ...tandaPlaneada(HOY), porciones: 3, items: [{ ...uno, kcal: 900 }] }
    expect(totalesDelPlan([planeada({ tanda, porciones: 2 })]).kcal.valor).toBe(600)
  })
})

describe('lo que se registra', () => {
  it('escala los gramos y la cantidad, con cuatro decimales', () => {
    expect(entradaDesdeComida(receta, 'cena').items).toMatchObject([
      { gramos: 100, cantidad: 0.5 },
      { gramos: 150, cantidad: 0.25 },
    ])
    const deTres = entradaDesdeComida({ ...receta, rinde: 3 }, 'cena', 2)
    expect(deTres.items[0]).toMatchObject({ gramos: 266.6667, cantidad: 1.3333 })
  })
  it('una planeada lleva sus porciones', () => {
    expect(entradaDesdePlan(planeada({ porciones: 2 }))).toMatchObject({
      comida_id: receta.id,
      plan_id: 'p1',
      items: [{ gramos: 200 }, { gramos: 300 }],
    })
  })
  it('una de una tanda la nombra y no manda los alimentos', async () => {
    responder.mockReturnValue(registrado({ id: 'i1', dia: HOY, repetido: false }))
    await registrar(
      entradaDesdePlan(planeada({ tanda: tandaPlaneada(HOY), porciones: 2 })),
      intento
    )
    const { p } = responder.mock.calls[0][0].cuerpo as { p: object }
    expect(p).toMatchObject({ tanda_id: 't-locro', porciones: 2, plan_id: 'p1' })
    expect(p).not.toHaveProperty('items')
    expect(p).not.toHaveProperty('comida_id')
  })
  it('sin la tanda, lo mismo que llevaba, sin descontar', () => {
    const entrada = entradaSinTanda(planeada({ tanda: tandaPlaneada(HOY), porciones: 2 }))
    expect(entrada).not.toHaveProperty('tanda_id')
    expect(entrada).toMatchObject({
      comida_id: receta.id,
      plan_id: 'p1',
      items: [
        { alimento_id: 'arroz-cocido', gramos: 200 },
        { alimento_id: 'carne', gramos: 300 },
      ],
    })
  })
  it('si a lo cocinado le falta un alimento, sale de la receta', () => {
    const tanda = tandaPlaneada(HOY)
    tanda.items[0].alimento_id = null
    expect(entradaSinTanda(planeada({ tanda }))).toMatchObject({
      items: [{ alimento_id: 'arroz', gramos: 100 }, { alimento_id: 'carne' }],
    })
  })
})

describe('repetir algo que salió de una tanda', () => {
  const registro = {
    id: 'r1',
    nombre: 'Locro inventado',
    momento: 'cena',
    tipo: 'detallado',
    comida_id: receta.id,
    tanda_id: 't-locro',
    tanda_porciones: 1,
    items: [{ alimento_id: 'arroz', gramos: 100, cantidad: 1, porcion_nombre: null }],
  } as unknown as Registro
  const pedidos = () => responder.mock.calls.map(([{ cuerpo }]) => (cuerpo as { p: object }).p)

  it('descuenta de ella', async () => {
    responder.mockReturnValue(registrado({ id: 'i1', dia: HOY, repetido: false }))
    await registrarDeNuevo(registro, {}, intento)
    expect(pedidos()).toHaveLength(1)
    expect(pedidos()[0]).toMatchObject({ tanda_id: 't-locro', porciones: 1 })
  })
  it('si no alcanza, se registra suelto', async () => {
    responder.mockReturnValueOnce(fallo('sin_porciones'))
    responder.mockReturnValue(registrado({ id: 'i1', dia: HOY, repetido: false }))
    await registrarDeNuevo(registro, {}, intento)
    expect(pedidos()[1]).toMatchObject({ comida_id: receta.id, items: [{ gramos: 100 }] })
    expect(pedidos()[1]).not.toHaveProperty('tanda_id')
  })
  it('otro error no la saca de la tanda', async () => {
    responder.mockReturnValue(fallo('sin_consentimiento'))
    await expect(registrarDeNuevo(registro, {}, intento)).rejects.toBeInstanceOf(ErrorDeDatos)
    expect(pedidos()).toHaveLength(1)
  })
})

describe('las porciones de una tanda', () => {
  const leida = {
    id: 't1',
    comida_id: receta.id,
    nombre: 'Locro inventado',
    cocinada_el: '2026-03-08',
    porciones: 6,
    descartadas: 1,
    registros: [{ tanda_porciones: 1.5 }, { tanda_porciones: null }],
    plan: [
      { dia: HOY, porciones: 1, salteada: false, registros: [] },
      { dia: '2026-03-12', porciones: 2, salteada: false, registros: [] },
      { dia: '2026-03-09', porciones: 1, salteada: false, registros: [] },
      { dia: '2026-03-12', porciones: 1, salteada: true, registros: [] },
      { dia: HOY, porciones: 1, salteada: false, registros: [{ id: 'r1' }] },
    ],
  }
  it('quedan las que nadie comió ni tiró; reservadas son las planeadas que faltan', () => {
    // 6 − 1 − 1,5 y 1 + 2.
    expect(contarPorciones(leida, HOY)).toMatchObject({ quedan: 3.5, reservadas: 3 })
  })
  it('las terminadas no vienen, tampoco si queda una miga de tercios', async () => {
    const tercios = [0.3333, 0.3333, 0.3333].map((tanda_porciones) => ({ tanda_porciones }))
    responder.mockReturnValue(
      Response.json([
        leida,
        { ...leida, id: 't2', porciones: 1, descartadas: 0, registros: tercios, plan: [] },
      ])
    )
    expect((await traerTandas(HOY)).map((t) => t.id)).toEqual(['t1'])
  })
  it('cocinar manda el id del intento, y una respuesta rara es un error', async () => {
    const cocinado = {
      id: 't1',
      comida_id: receta.id,
      cocinada_el: HOY,
      veces: 2,
      porciones: 8,
      plan_ids: ['p1'],
    }
    responder.mockReturnValueOnce(Response.json({ id: 't1', repetido: false, planeadas: 1 }))
    expect(await cocinar(cocinado)).toEqual({ id: 't1', planeadas: 1 })
    expect(responder.mock.calls[0][0]).toMatchObject({ tabla: 'cocinar', cuerpo: { p: cocinado } })
    responder.mockReturnValueOnce(Response.json(null))
    await expect(cocinar(cocinado)).rejects.toThrow()
  })
})

describe('copiar lo que sale de una tanda', () => {
  const tanda = tandaDeEjemplo(HOY)
  const deTanda = (dia: string, porciones = 1) => ({
    ...copiaDe(planeada({ porciones }), { dia }),
    tanda_id: tanda.id,
  })
  const tandas = (lista: readonly Tanda[], ...anotaciones: ReturnType<typeof deTanda>[]) =>
    conLaTandaSiAlcanza(anotaciones, lista).map((a) => a.tanda_id)

  it('la conserva mientras alcance lo que no está reservado', () => {
    // Quedan 3 y 1 está planeada: alcanza para dos.
    expect(
      tandas([tanda], deTanda('2026-03-11'), deTanda('2026-03-12'), deTanda('2026-03-13'))
    ).toEqual([tanda.id, tanda.id, null])
    expect(tandas([tanda], deTanda(HOY, 2.5), deTanda(HOY, 1))).toEqual([null, tanda.id])
  })
  it('una que ya se terminó no va', () => {
    expect(tandas([], deTanda(HOY))).toEqual([null])
  })
  it('sin nada cocinado ni se pregunta qué queda', async () => {
    const [copia] = await copiarAlPlan([{ planeada: planeada({ porciones: 2 }), dia: HOY }])
    expect(copia).toMatchObject({ comida_id: receta.id, porciones: 2 })
    expect(copia).not.toHaveProperty('tanda_id')
    expect(responder).not.toHaveBeenCalled()
  })
})

describe('las planeadas que pueden salir de lo que se cocina', () => {
  const p = (id: string, dia: string, cambios: Partial<Planeada> = {}) =>
    planeadaDeEjemplo(id, dia, 'cena', { comida: receta, ...cambios })

  it('solo las del mismo plato, sin resolver y sin otra tanda', () => {
    const plan = [
      p('si', HOY),
      p('otra-tanda', HOY, { tanda: tandaPlaneada(HOY) }),
      p('salteada', HOY, { salteada: true }),
      p('a-ojo', HOY, { comida: null }),
    ]
    expect(planeadasDelPlato(plan, receta.id, HOY).map(({ id }) => id)).toEqual(['si'])
  })
  it('marca las que alcanzan por fecha, y primero desde la que se cocina', () => {
    const plan = [p('a', HOY), p('b', '2026-03-11', { porciones: 2 }), p('c', '2026-03-12')]
    expect([...lasQueAlcanzan(plan, 2)]).toEqual(['a', 'c'])
    expect([...lasQueAlcanzan(plan, 2, 'b')]).toEqual(['b'])
  })
})

describe('ajustar', () => {
  // Salieron 4 y quedan 3.
  const tanda = tandaDeEjemplo(HOY)
  it('lo que comió otro o se tiró se suma a lo descartado', () => {
    expect(calcularAjuste({ ...tanda, descartadas: 0.5 }, 'tirada', '1').valor).toEqual({
      cambios: { descartadas: 1.5 },
      quedan: 2,
    })
    expect(calcularAjuste(tanda, 'otra-persona', '3,5').error).toMatch(/No alcanza/)
  })
  it('corregir cuántas salieron no puede dejar menos de lo que ya se usó', () => {
    expect(calcularAjuste(tanda, 'salieron', '6').valor).toEqual({
      cambios: { porciones: 6 },
      quedan: 5,
    })
    expect(calcularAjuste(tanda, 'salieron', '1').valor?.quedan).toBe(0)
    expect(calcularAjuste(tanda, 'salieron', '0,5').error).toMatch(/1 porción/)
  })
})

it('escribe y lee porciones', () => {
  expect([0.5, 1, 1.5, 2].map(escribirPorciones)).toEqual([
    'media porción',
    '1 porción',
    '1,5 porciones',
    '2 porciones',
  ])
  expect(describirTanda(tandaDeEjemplo(HOY))).toBe('Quedan 3 porciones · 1 planeada')
  expect(unaPorcion({ quedan: 0.5 })).toBe(0.5)
  expect(leerPorcionesDe({ quedan: 0.3333 }, '0,33')).toEqual({ valor: 0.3333 })
  expect(leerPorcionesDe({ quedan: 2 }, 'dos').error).toBeDefined()
})
