import { describe, expect, it } from 'vitest'
import { avisoDeQueFalta, cantidadDe, escribirPeso } from '@/paginas/compras/cantidades'
import { errorDelRango, escribirRango, rangoDe, rangoInicial } from '@/paginas/compras/rangos'
import { comoTexto, separar } from '@/paginas/compras/secciones'
import { crearItem } from './_server'

describe('cantidades', () => {
  it.each([
    [3.2, '4 g'],
    [287, '290 g'],
    [300.4, '300 g'],
    [560, '600 g'],
    [996, '1 kg'],
    [1180, '1,2 kg'],
    [12_300, '13 kg'],
  ])('%d g se escribe «%s»', (gramos, texto) => expect(escribirPeso(gramos)).toBe(texto))

  it('dice cuántas, en plural, y si el peso es ya cocido', () => {
    const de = (cambios: Parameters<typeof crearItem>[1]) => cantidadDe(crearItem('x', cambios))
    expect(de({ gramos: 300 })).toBe('unos 300 g')
    expect(de({ gramos: 450, unidades: 2.5, unidad: 'unidad' })).toBe('3 unidades · unos 450 g')
    expect(de({ gramos: 150, unidades: 1, unidad: 'unidad mediana' })).toBe(
      '1 unidad mediana · unos 150 g'
    )
    expect(de({ gramos: 1200, unidades: 2, unidad: 'unidad (grande)' })).toBe(
      '2 unidades (grande) · 1,2 kg'
    )
    expect(de({ gramos: 200, cocido: true })).toBe('unos 200 g · peso ya cocido')
    expect(de({ gramos: 200, cantidad: '2 paquetes' })).toBe('2 paquetes')
    expect(de({ gramos: null })).toBeNull()
  })

  it('avisa cuánto falta', () => {
    expect(avisoDeQueFalta(crearItem('x', { gramos: 500, tachado_gramos: 300 }))).toBe(
      'Compraste para 300 g, ahora hacen falta 500 g'
    )
  })
})

describe('separar', () => {
  const TACHADO = { tachado_en: '2026-03-10T10:00:00Z', tachado_gramos: 300 }
  const secciones = separar([
    crearItem('Leche', { rubro: 'lacteos' }),
    crearItem('Pan', { origen: 'mano', rubro: 'otros', gramos: null, cantidad: '1' }),
    crearItem('Tomate', { rubro: 'verduleria' }),
    crearItem('Ajo', { rubro: 'verduleria' }),
    crearItem('Arroz', TACHADO),
    crearItem('Lentejas', { ...TACHADO, gramos: 500 }),
    crearItem('Sal', { ...TACHADO, gramos: 310 }),
    crearItem('Azúcar', { quitado: true }),
  ])

  it('por rubro en el orden del súper, con lo que ahora falta de vuelta en el suyo', () => {
    expect(secciones.porComprar.map((s) => [s.etiqueta, s.items.map((i) => i.nombre)])).toEqual([
      ['Verdulería', ['Ajo', 'Tomate']],
      ['Almacén', ['Lentejas']],
      ['Lácteos', ['Leche']],
      ['Otros', ['Pan']],
    ])
    expect(secciones.tachados.map((i) => i.nombre)).toEqual(['Arroz', 'Sal'])
    expect(secciones.quitados.map((i) => i.nombre)).toEqual(['Azúcar'])
  })

  it('como texto, solo lo que falta comprar', () => {
    const texto = comoTexto(secciones)
    expect(texto).toContain('Verdulería\n- Ajo: unos 300 g\n- Tomate: unos 300 g')
    expect(texto).toContain('- Pan: 1')
    expect(texto).not.toContain('Arroz')
  })
})

describe('rangos', () => {
  // Jueves.
  const HOY = '2026-03-12'

  it('lo que queda de la semana y la que viene, nunca antes de hoy', () => {
    expect(rangoDe('esta', HOY)).toEqual({ desde: HOY, hasta: '2026-03-15' })
    expect(rangoDe('proxima', HOY)).toEqual({ desde: '2026-03-16', hasta: '2026-03-22' })
    expect(rangoInicial({ desde: '2026-03-09', hasta: '2026-03-15' }, HOY)).toMatchObject({
      opcion: 'esta',
      desde: HOY,
    })
    expect(rangoInicial({ desde: '2026-03-14', hasta: '2026-03-18' }, HOY).opcion).toBe('a-mano')
    expect(rangoInicial(null, '2026-03-15').opcion).toBe('proxima')
  })

  it('dice qué tiene de malo lo elegido a mano', () => {
    expect(errorDelRango({ desde: '', hasta: HOY }, HOY)).toMatch(/Completá/)
    expect(errorDelRango({ desde: '2026-03-11', hasta: HOY }, HOY)).toMatch(/hoy o después/)
    expect(errorDelRango({ desde: '2026-03-14', hasta: '2026-03-13' }, HOY)).toMatch(/posterior/)
    expect(errorDelRango({ desde: HOY, hasta: '2026-04-13' }, HOY)).toMatch(/un mes/)
    expect(errorDelRango({ desde: HOY, hasta: '2026-04-12' }, HOY)).toBeNull()
  })

  it('se escribe corto', () => {
    expect(escribirRango({ desde: '2026-03-09', hasta: '2026-03-15' })).toBe('9 al 15 de marzo')
    expect(escribirRango({ desde: '2026-03-30', hasta: '2026-04-05' })).toBe(
      '30 de marzo al 5 de abril'
    )
  })
})
