import { describe, expect, it } from 'vitest'
import {
  aporte,
  compararConObjetivo,
  NUTRIENTES,
  sumarAportes,
  type Nutrientes,
} from '@/lib/nutricion'

const con = (valores: Partial<Nutrientes>): Nutrientes => ({
  ...(Object.fromEntries(NUTRIENTES.map((n) => [n, null])) as Nutrientes),
  ...valores,
})

describe('aporte', () => {
  it('150 g de algo con 130 kcal cada 100 son 195', () => {
    expect(aporte(con({ kcal: 130 }), 150).kcal).toBe(195)
  })

  it('un cero es un dato y un vacío no', () => {
    const a = aporte(con({ grasas_g: 0 }), 150)
    expect(a.grasas_g).toBe(0)
    expect(a.fibra_g).toBeNull()
  })

  it('rechaza gramos imposibles', () => {
    expect(() => aporte(con({}), Number.NaN)).toThrow(RangeError)
    expect(() => aporte(con({}), -1)).toThrow(RangeError)
  })
})

describe('sumarAportes', () => {
  it('marca parcial solo el nutriente al que le falta un dato', () => {
    const t = sumarAportes([con({ kcal: 100, fibra_g: 2 }), con({ kcal: 50.5 })])
    expect(t.kcal).toEqual({ valor: 150.5, parcial: false, sinDato: 0 })
    expect(t.fibra_g).toEqual({ valor: 2, parcial: true, sinDato: 1 })
  })

  it('si no se conoce nada el total es desconocido, no 0', () => {
    expect(sumarAportes([con({})]).kcal).toEqual({ valor: null, parcial: true, sinDato: 1 })
  })

  it('sin nada cargado es 0 y completo', () => {
    expect(sumarAportes([]).kcal).toEqual({ valor: 0, parcial: false, sinDato: 0 })
  })

  it('no arrastra el ruido de los decimales', () => {
    expect(sumarAportes([con({ kcal: 0.1 }), con({ kcal: 0.2 })]).kcal.valor).toBe(0.3)
  })
})

describe('compararConObjetivo', () => {
  const objetivo = {
    kcal: 2000,
    proteinas_g: 100,
    carbohidratos_g: null,
    grasas_g: null,
    fibra_g: 25,
  }

  it('da números, conserva lo parcial y no compara donde no hay meta', () => {
    const c = compararConObjetivo(
      sumarAportes([con({ kcal: 2500, proteinas_g: 40 }), con({ kcal: 0 })]),
      objetivo
    )
    expect(c.kcal).toEqual({
      objetivo: 2000,
      valor: 2500,
      parcial: false,
      diferencia: 500,
      proporcion: 1.25,
    })
    expect(c.proteinas_g).toMatchObject({ valor: 40, parcial: true, diferencia: -60 })
    expect(c.carbohidratos_g).toBeNull()
    expect(c.fibra_g).toMatchObject({ valor: null, diferencia: null, proporcion: null })
  })
})
