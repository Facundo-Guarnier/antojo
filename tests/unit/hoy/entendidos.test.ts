import { describe, expect, it } from 'vitest'
import { EN_GRAMOS } from '@/components/alimentos/renglones'
import type { ItemInterpretado } from '@/datos/ia'
import { conOtroAlimento, leerEntendidos } from '@/paginas/hoy/escribir/entendidos'
import { ARROZ_COCIDO, CATALOGO, GUISO, HUEVO } from '@/stories/alimentos/_ejemplos'

const leer = (cambios: Partial<ItemInterpretado>) =>
  leerEntendidos(
    [
      {
        texto: 'x',
        alimento_id: HUEVO.id,
        porcion_id: null,
        cantidad: 1,
        gramos: null,
        ...cambios,
      },
    ],
    CATALOGO,
    () => 'c'
  )[0]

describe('la cantidad que se entendió', () => {
  it('los gramos escritos ganan sobre la porción', () => {
    const { renglon, aRevisar } = leer({ porcion_id: 'huevo-0', cantidad: 2, gramos: 90 })
    expect(renglon).toMatchObject({ medida: EN_GRAMOS, texto: '90' })
    expect(aRevisar).toBe(false)
  })

  it('sin porción dicha supone la de siempre y pide revisarla', () => {
    const { renglon, aRevisar } = leer({ cantidad: 3 })
    expect(renglon).toMatchObject({ medida: 'huevo-0', texto: '3' })
    expect(aRevisar).toBe(true)
  })

  it('«200» sin porción no son 200 porciones: queda la de siempre, a revisar', () => {
    for (const cantidad of [21, 200]) {
      expect(leer({ cantidad })).toMatchObject({
        renglon: { medida: 'huevo-0', texto: '1' },
        aRevisar: true,
      })
    }
    expect(leer({ cantidad: 20 }).renglon?.texto).toBe('20')
  })

  it('más de 10 kg por porciones tampoco: 200 platos de arroz', () => {
    expect(
      leer({ alimento_id: ARROZ_COCIDO.id, porcion_id: 'arroz-cocido-0', cantidad: 200 })
    ).toMatchObject({ renglon: { medida: 'arroz-cocido-0', texto: '1' }, aRevisar: true })
    // Muchas de algo chico sí.
    expect(leer({ porcion_id: 'huevo-0', cantidad: 30 })).toMatchObject({
      renglon: { texto: '30' },
      aRevisar: false,
    })
  })

  it('una porción de otro alimento no se usa', () => {
    expect(leer({ porcion_id: 'arroz-cocido-1' })).toMatchObject({
      renglon: { medida: 'huevo-0' },
      aRevisar: true,
    })
  })

  it('un alimento sin porciones no lee «2» como dos gramos', () => {
    const { renglon, aRevisar } = leer({ alimento_id: GUISO.id, cantidad: 2 })
    expect(renglon).toMatchObject({ medida: EN_GRAMOS, texto: '100' })
    expect(aRevisar).toBe(true)
  })

  it('una cantidad que no se puede guardar no llega: queda la de siempre, a revisar', () => {
    expect(leer({ porcion_id: 'huevo-0', cantidad: 999_999 })).toMatchObject({
      renglon: { texto: '1' },
      aRevisar: true,
    })
  })
})

describe('cambiar el alimento', () => {
  it('lo que no se había encontrado conserva los gramos escritos', () => {
    const e = leer({ alimento_id: null, gramos: 80 })
    expect(e.renglon).toBeNull()
    expect(conOtroAlimento(e, ARROZ_COCIDO).renglon).toMatchObject({
      medida: EN_GRAMOS,
      texto: '80',
    })
  })

  it('los 100 g supuestos no pasan como si se hubieran escrito', () => {
    const e = leer({ alimento_id: GUISO.id, cantidad: 2 })
    expect(conOtroAlimento(e, ARROZ_COCIDO)).toMatchObject({
      renglon: { medida: 'arroz-cocido-0', texto: '2' },
      aRevisar: true,
    })
  })
})
