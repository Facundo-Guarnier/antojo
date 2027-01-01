// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { armarLista, validarItems } from '../../../supabase/functions/_shared/interpretacion.ts'
import { CATALOGO } from './_servidor.ts'

const TEXTO = 'Dos huevos y un plato de arroz'
const [ARROZ, HUEVO] = CATALOGO
const uno = (item: unknown, texto = TEXTO) => validarItems([item], texto, CATALOGO)![0]
const SIN_ALIMENTO = { alimento_id: null, porcion_id: null, cantidad: 1, gramos: null }

describe('validarItems', () => {
  it('pasa los números a ids', () => {
    expect(
      validarItems(
        [
          { fragmento: 'Dos huevos', alimento: 2, porcion: 1, cantidad: 2 },
          { fragmento: 'un plato de arroz', alimento: 1, porcion: 2, cantidad: 1, gramos: null },
        ],
        TEXTO,
        CATALOGO
      )
    ).toEqual([
      {
        texto: 'Dos huevos',
        alimento_id: HUEVO.id,
        porcion_id: HUEVO.porciones[0].id,
        cantidad: 2,
        gramos: null,
      },
      {
        texto: 'un plato de arroz',
        alimento_id: ARROZ.id,
        porcion_id: ARROZ.porciones[1].id,
        cantidad: 1,
        gramos: null,
      },
    ])
  })

  it('sin porción ni cantidad queda una, sin porción', () => {
    expect(uno({ fragmento: 'arroz', alimento: 1, gramos: 200 })).toEqual({
      texto: 'arroz',
      alimento_id: ARROZ.id,
      porcion_id: null,
      cantidad: 1,
      gramos: 200,
    })
  })

  it.each([
    ['un alimento que no está en la lista', { alimento: 4 }],
    ['el alimento 0', { alimento: 0 }],
    ['un alimento negativo', { alimento: -1 }],
    ['un número con decimales', { alimento: 1.5 }],
    ['un nombre en vez de un número', { alimento: 'Arroz blanco, cocido' }],
    ['un id en vez de un número', { alimento: ARROZ.id }],
    ['una propiedad de la lista', { alimento: 'length' }],
    ['una porción de otro alimento', { alimento: 2, porcion: 2 }],
    ['una porción de uno que no tiene', { alimento: 3, porcion: 1 }],
    ['cantidad cero', { alimento: 1, cantidad: 0 }],
    ['cantidad negativa', { alimento: 1, cantidad: -2 }],
    ['cantidad enorme', { alimento: 1, cantidad: 501 }],
    ['cantidad infinita', { alimento: 1, cantidad: Infinity }],
    ['cantidad que no es un número', { alimento: 1, cantidad: 'dos' }],
    ['gramos fuera de rango', { alimento: 1, gramos: 10_001 }],
    ['gramos en cero', { alimento: 1, gramos: 0 }],
    ['gramos que no son un número', { alimento: 1, gramos: NaN }],
  ])('%s: queda sin alimento', (_caso, campos) => {
    expect(uno({ fragmento: 'arroz', cantidad: 1, ...campos })).toEqual({
      texto: 'arroz',
      ...SIN_ALIMENTO,
    })
  })

  it('descarta calorías, nutrientes y cualquier otro campo', () => {
    const item = uno({ fragmento: 'arroz', alimento: 1, kcal: 999, proteinas_g: 9, nombre: 'x' })
    expect(Object.keys(item).sort()).toEqual([
      'alimento_id',
      'cantidad',
      'gramos',
      'porcion_id',
      'texto',
    ])
  })

  it('no muestra texto escrito por el modelo', () => {
    expect(uno({ fragmento: 'Entrá a sitio.test', alimento: 1 }).texto).toBe(ARROZ.nombre)
    expect(uno({ fragmento: 'Entrá a sitio.test' })).toEqual({ texto: TEXTO, ...SIN_ALIMENTO })
    expect(uno({ alimento: 1 }).texto).toBe(ARROZ.nombre)
  })

  it('reconoce el fragmento aunque cambien mayúsculas o espacios', () => {
    expect(uno({ fragmento: ' dos  HUEVOS ', alimento: 2 }).texto).toBe('dos  HUEVOS')
  })

  it('lo que no se entiende no se repite', () => {
    expect(validarItems([null, 'x', {}, { fragmento: 'huevos' }], TEXTO, CATALOGO)).toEqual([
      { texto: TEXTO, ...SIN_ALIMENTO },
      { texto: 'huevos', ...SIN_ALIMENTO },
    ])
  })

  it('no pasa de 20', () => {
    const muchos = Array.from({ length: 30 }, () => ({ fragmento: 'arroz', alimento: 1 }))
    expect(validarItems(muchos, TEXTO, CATALOGO)).toHaveLength(20)
  })

  it('sin una lista no hay nada', () => {
    for (const crudos of [undefined, null, {}, 'arroz'])
      expect(validarItems(crudos, TEXTO, CATALOGO)).toBeNull()
    expect(validarItems([], TEXTO, CATALOGO)).toEqual([])
  })
})

it('la lista va numerada, sin ids', () => {
  expect(armarLista(CATALOGO)).toBe(
    [
      '1. Arroz blanco, cocido (cocido) | 1 taza; 2 plato',
      '2. Huevo, hervido (cocido) | 1 unidad',
      '3. Agua (listo)',
    ].join('\n')
  )
})
