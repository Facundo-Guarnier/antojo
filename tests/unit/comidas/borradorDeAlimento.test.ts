import { describe, expect, it } from 'vitest'
import {
  borradorDesde,
  borradorNuevo,
  convertidoA100g,
  validarAlimento,
  type BorradorDeAlimento,
} from '@/paginas/comidas/alimentos/borradorDeAlimento'
import { leerNumero } from '@/paginas/comidas/formulario/numeros'
import { escribirValor } from '@/paginas/comidas/nutrientes'
import { YOGUR_PROPIO } from '@/stories/paginas/_comidasDeEjemplo'

const FIJO = { id: 'a1', sinonimos: ['otro nombre'] }
const con = (cambios: Partial<BorradorDeAlimento>, valores: Record<string, string> = {}) => {
  const base = borradorNuevo('Galletitas inventadas')
  return { ...base, ...cambios, valores: { ...base.valores, ...valores } }
}

describe('validarAlimento', () => {
  it('un campo vacío queda sin dato y un cero escrito queda en cero', () => {
    const { alimento } = validarAlimento(con({}, { kcal: '120,5', sodio_mg: '0' }), FIJO)
    expect(alimento).toMatchObject({ kcal: 120.5, sodio_mg: 0, grasas_g: null, hierro_mg: null })
    expect(alimento?.sinonimos).toEqual(['otro nombre'])
  })

  it('los valores por porción se pasan a 100 g', () => {
    const borrador = con(
      { base: 'porcion', gramosDeLaBase: '30' },
      { kcal: '120', grasas_g: '4,5' }
    )
    expect(validarAlimento(borrador, FIJO).alimento).toMatchObject({ kcal: 400, grasas_g: 15 })
    expect(convertidoA100g(borrador, 'kcal')).toBe(400)
    expect(convertidoA100g(borrador, 'fibra_g')).toBeNull()
  })

  it('por porción sin su peso no se puede guardar, y no muestra una conversión', () => {
    const borrador = con({ base: 'porcion' }, { kcal: '120' })
    const { alimento, errores } = validarAlimento(borrador, FIJO)
    expect(alimento).toBeNull()
    expect(Object.keys(errores)).toEqual(['gramosDeLaBase'])
    expect(convertidoA100g(borrador, 'kcal')).toBeNull()
  })

  it('lo imposible se dice en su campo, con el valor ya convertido', () => {
    const borrador = con({ base: 'porcion', gramosDeLaBase: '10' }, { grasas_g: '20' })
    expect(validarAlimento(borrador, FIJO).errores).toEqual({
      'valores.grasas_g': expect.stringContaining('Da 200 g cada 100 g'),
    })
  })

  it('junta los errores de todos los campos, también los de las porciones', () => {
    const { errores } = validarAlimento(
      con(
        {
          nombre: '  ',
          porciones: [
            { id: 'p1', nombre: 'Taza', gramos: '' },
            { id: 'p2', nombre: 'taza ', gramos: '0' },
          ],
        },
        { kcal: '1.500', sodio_mg: '-3' }
      ),
      FIJO
    )
    expect(Object.keys(errores).sort()).toEqual([
      'nombre',
      'porciones.0.gramos',
      'porciones.0.nombre',
      'porciones.1.gramos',
      'porciones.1.nombre',
      'valores.kcal',
      'valores.sodio_mg',
    ])
    expect(errores['valores.kcal']).toMatch(/punto es de miles/)
  })

  it('siempre hay una sola porción predeterminada, aunque se quite la elegida', () => {
    const porciones = [
      { id: 'p1', nombre: 'taza', gramos: '200' },
      { id: 'p2', nombre: 'vaso', gramos: '180' },
    ]
    const elegidas = (predeterminada: string | null) =>
      validarAlimento(con({ porciones, predeterminada }), FIJO)
        .alimento?.porciones.filter((p) => p.predeterminada)
        .map((p) => p.id)
    expect(elegidas('p2')).toEqual(['p2'])
    expect(elegidas('una-quitada')).toEqual(['p1'])
  })

  it('abrir y guardar uno sin tocarlo no cambia nada', () => {
    const { alimento } = validarAlimento(borradorDesde(YOGUR_PROPIO), {
      id: YOGUR_PROPIO.id,
      sinonimos: YOGUR_PROPIO.sinonimos,
    })
    expect(alimento).toMatchObject({
      kcal: 72.5,
      fibra_g: null,
      origen: 'etiqueta',
      porciones: [
        { id: 'yogur-0', nombre: 'pote', gramos: 190, predeterminada: true },
        { id: 'yogur-1', nombre: 'cucharada', gramos: 15, predeterminada: false },
      ],
    })
  })
})

it.each([
  ['0', 0],
  ['0,0', 0],
  ['0,5', 0.5],
  ['12.5', 12.5],
  ['1.500', null],
  ['abc', null],
])('leerNumero(%s)', (texto, numero) => expect(leerNumero(texto)).toBe(numero))

it('un valor que se redondearía a cero no se muestra como cero', () => {
  expect(escribirValor('hierro_mg', 0.01)).toBe('menos de 0,1 mg')
  expect(escribirValor('hierro_mg', 0)).toBe('0 mg')
  expect(escribirValor('kcal', null)).toBe('sin dato')
})
