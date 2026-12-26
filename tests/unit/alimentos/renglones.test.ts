import { describe, expect, it } from 'vitest'
import { escribirCantidad, escribirKcal, leerCantidad } from '@/components/alimentos/cantidades'
import {
  conOtraMedida,
  conUnPaso,
  EN_GRAMOS,
  ingredientesDe,
  itemsDe,
  reducirLista,
  renglonesDeIngredientes,
  renglonesDeItems,
  renglonNuevo,
  totalesDeRenglones,
  type EstadoDeLaLista,
  type Renglon,
} from '@/components/alimentos/renglones'
import type { Ingrediente } from '@/datos/comidas'
import type { ItemRegistrado } from '@/datos/registros'
import { ARROZ_COCIDO, CATALOGO, GUISO, HUEVO } from '@/stories/alimentos/_ejemplos'

const con = (r: Renglon, texto: string): Renglon => ({ ...r, texto })
const arroz = renglonNuevo(ARROZ_COCIDO, 'r1')
const huevo = renglonNuevo(HUEVO, 'r2')

describe('cantidades', () => {
  it.each([
    ['1,5', 1.5],
    ['1.5', 1.5],
    [' 2 ', 2],
    [',5', 0.5],
    ['1,', 1],
    ['0,3333', 0.3333],
  ])('lee «%s»', (texto, numero) => expect(leerCantidad(texto)).toBe(numero))
  it.each(['', '0', '0,0', '-1', 'dos', '1.500', '1,2,3', ',', '1e3'])('no acepta «%s»', (texto) =>
    expect(leerCantidad(texto)).toBeNull()
  )
  it('escribe con coma y sin ruido de decimales', () => {
    expect(escribirCantidad(0.1 + 0.2)).toBe('0,3')
  })
  it('sin calorías dice «sin dato», no 0', () => {
    expect(escribirKcal(null)).toBe('kcal sin dato')
    expect(escribirKcal(0)).toBe('0 kcal')
    expect(escribirKcal(0.4)).toBe('menos de 1 kcal')
  })
})

describe('un renglón', () => {
  it('arranca en una porción predeterminada, o en 100 g si no hay porciones', () => {
    expect(itemsDe([arroz])).toEqual([
      { alimento_id: 'arroz-cocido', gramos: 150, cantidad: 1, porcion_nombre: 'plato' },
    ])
    expect(itemsDe([renglonNuevo(GUISO, 'r')])).toEqual([
      { alimento_id: 'guiso', gramos: 100, cantidad: 1, porcion_nombre: null },
    ])
  })
  it('el paso cae en múltiplos de media porción y no baja de media', () => {
    expect(conUnPaso(arroz, 1)?.texto).toBe('1,5')
    expect(conUnPaso(con(arroz, '1,2'), 1)?.texto).toBe('1,5')
    expect(conUnPaso(con(arroz, '1,2'), -1)?.texto).toBe('1')
    expect(conUnPaso(con(arroz, '0,5'), -1)).toBeNull()
    expect(conUnPaso(con(arroz, ''), 1)?.texto).toBe('0,5')
  })
  it('en gramos el paso es de 10', () => {
    const enGramos = { ...arroz, medida: EN_GRAMOS, texto: '155' }
    expect(conUnPaso(enGramos, 1)?.texto).toBe('160')
    expect(conUnPaso(enGramos, -1)?.texto).toBe('150')
  })
  it('pasar a gramos y volver conserva lo que pesaba', () => {
    const enGramos = conOtraMedida(con(arroz, '1,5'), EN_GRAMOS)
    expect(enGramos.texto).toBe('225')
    expect(conOtraMedida(enGramos, 'arroz-cocido-0').texto).toBe('1,5')
  })
  it('no pasa de lo que acepta la base', () => {
    expect(itemsDe([con(arroz, '9999')])).toBeNull()
    expect(conUnPaso({ ...arroz, medida: EN_GRAMOS, texto: '100000' }, 1)).toBeNull()
  })
})

describe('la lista', () => {
  const vacia: EstadoDeLaLista = { renglones: [], aviso: '' }
  const agregar = (estado: EstadoDeLaLista, alimento = HUEVO, clave = 'x') =>
    reducirLista(estado, { tipo: 'agregar', alimento, clave })

  it('el mismo alimento otra vez suma una porción y no repite el renglón', () => {
    const estado = agregar(agregar(vacia), HUEVO, 'y')
    expect(itemsDe(estado.renglones)).toEqual([
      { alimento_id: 'huevo', gramos: 100, cantidad: 2, porcion_nombre: 'unidad' },
    ])
    expect(estado.aviso).toBe('Huevo duro ya estaba: ahora 2 × unidad.')
  })
  it('si estaba en gramos, suma lo que pesa una porción', () => {
    const inicial = { renglones: [{ ...huevo, medida: EN_GRAMOS, texto: '70' }], aviso: '' }
    expect(itemsDe(agregar(inicial).renglones)?.[0].gramos).toBe(120)
  })
  it('vacía o con una cantidad sin completar no da nada para guardar', () => {
    expect(itemsDe([])).toBeNull()
    expect(itemsDe([arroz, con(huevo, '')])).toBeNull()
    expect(ingredientesDe([arroz, con(huevo, '0')])).toBeNull()
  })
  it('un dato que falta o una cantidad sin completar dejan el total parcial', () => {
    expect(totalesDeRenglones([arroz, huevo]).kcal).toMatchObject({ valor: 270, parcial: false })
    expect(totalesDeRenglones([arroz, renglonNuevo(GUISO, 'g')]).kcal).toMatchObject({
      valor: 195,
      parcial: true,
    })
    expect(totalesDeRenglones([arroz, con(huevo, '')]).kcal.parcial).toBe(true)
  })
})

describe('lo ya guardado', () => {
  const ingrediente = (cambios: Partial<Ingrediente>): Ingrediente => {
    const { porciones: _, ...alimento } = ARROZ_COCIDO
    return {
      id: 'i1',
      alimento_id: 'arroz-cocido',
      porcion_id: 'arroz-cocido-0',
      cantidad: 2,
      gramos: 300,
      orden: 0,
      alimento,
      porcion: { nombre: 'plato', gramos: 150 },
      ...cambios,
    }
  }
  const item = (cambios: Partial<ItemRegistrado>) =>
    ({
      id: 'i1',
      alimento_id: 'arroz-cocido',
      nombre: 'Arroz',
      cantidad: 1,
      porcion_nombre: 'plato',
      gramos: 150,
      ...cambios,
    }) as ItemRegistrado

  it('una comida habitual sin cambios se guarda igual que estaba', () => {
    const vuelta = (i: Ingrediente) => ingredientesDe(renglonesDeIngredientes([i], CATALOGO))?.[0]
    expect(vuelta(ingrediente({}))).toEqual({
      alimento_id: 'arroz-cocido',
      porcion_id: 'arroz-cocido-0',
      cantidad: 2,
      gramos: 300,
    })
    // El plato pesaba otra cosa cuando se guardó.
    expect(vuelta(ingrediente({ cantidad: 3, gramos: 400 }))).toMatchObject({
      porcion_id: 'arroz-cocido-0',
      cantidad: 3,
      gramos: 400,
    })
  })
  it('un alimento archivado se conserva en la comida', () => {
    expect(ingredientesDe(renglonesDeIngredientes([ingrediente({})], []))?.[0].gramos).toBe(300)
  })
  it('un registro separa lo que ya no se puede volver a guardar', () => {
    const { renglones, sinAlimento } = renglonesDeItems(
      [item({}), item({ id: 'i2', alimento_id: null }), item({ id: 'i3', alimento_id: 'otro' })],
      CATALOGO
    )
    expect(itemsDe(renglones)).toEqual([
      { alimento_id: 'arroz-cocido', gramos: 150, cantidad: 1, porcion_nombre: 'plato' },
    ])
    expect(sinAlimento.map((i) => i.id)).toEqual(['i2', 'i3'])
  })
})
