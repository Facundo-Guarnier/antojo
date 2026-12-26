import { describe, expect, it, vi } from 'vitest'
import { buscarAlimentos, type Alimento } from '@/datos/alimentos'
import { exigir, exigirAlguna, TAMANO_DE_PAGINA, traerTodo } from '@/datos/cliente'
import { conIntento, type Intento } from '@/datos/escritura'
import { objetivoVigente, type Objetivo } from '@/datos/objetivos'
import { entradaDesdeRegistro, sinRepetidos, type Registro } from '@/datos/registros'
import { causaDeError } from '@/lib/causa-de-error'

const alimento = (nombre: string, sinonimos: string[] = []) =>
  ({ id: nombre, nombre, sinonimos }) as unknown as Alimento
const nombres = (lista: Alimento[]) => lista.map((a) => a.nombre)

describe('buscarAlimentos', () => {
  const lista = [
    alimento('Azúcar'),
    alimento('Café con azúcar'),
    alimento('Fideos, cocidos', ['pasta', 'ñoquis']),
    alimento('Milanesa', ['mila']),
  ]

  it('ignora acentos y mayúsculas, y pone primero lo que empieza igual', () => {
    expect(nombres(buscarAlimentos(lista, 'AZUCAR'))).toEqual(['Azúcar', 'Café con azúcar'])
  })
  it('encuentra por sinónimo y con las palabras en cualquier orden', () => {
    expect(nombres(buscarAlimentos(lista, 'noquis'))).toEqual(['Fideos, cocidos'])
    expect(nombres(buscarAlimentos(lista, 'cocidos fid'))).toEqual(['Fideos, cocidos'])
  })
  it('sin texto devuelve todo; sin coincidencias, nada', () => {
    expect(buscarAlimentos(lista, '  ')).toHaveLength(4)
    expect(buscarAlimentos(lista, 'azucar milanesa')).toEqual([])
  })
})

describe('errores', () => {
  const falla = (code: string, message: string, status: number) =>
    exigir(Promise.resolve({ data: null, error: { code, message }, status }))

  it('conserva el motivo que manda la base', async () => {
    await expect(falla('42501', 'sin_consentimiento', 403)).rejects.toMatchObject({
      motivo: 'sin_consentimiento',
      code: '42501',
      status: 403,
    })
  })
  it('no repite el texto de la base, que puede citar un dato', async () => {
    const error: Error = await falla('22P02', 'invalid input: "nota íntima"', 400).catch((e) => e)
    expect(error).toMatchObject({ motivo: 'dato_invalido' })
    expect(JSON.stringify([error.message, error])).not.toContain('íntima')
  })
  it('una falla de red se reconoce como tal', async () => {
    const error = await falla('', 'TypeError: Failed to fetch', 0).catch((e) => e)
    expect(causaDeError(error)).toBe('sin-conexion')
  })
  it('un cambio que no alcanzó a ninguna fila es un error', async () => {
    await expect(
      exigirAlguna(Promise.resolve({ data: [], error: null, status: 200 }))
    ).rejects.toMatchObject({ motivo: 'no_existe' })
  })
})

describe('traerTodo', () => {
  const de = (total: number) =>
    vi.fn(async (desde: number, hasta: number) => ({
      data: Array.from({ length: total }, (_, i) => i).slice(desde, hasta + 1),
      error: null,
      status: 200,
    }))

  it.each([0, 999, 1000, 2500])('trae las %i filas una sola vez', async (total) => {
    const filas = await traerTodo(de(total))
    expect(new Set(filas).size).toBe(total)
    expect(filas).toHaveLength(total)
  })
  it('si falla la segunda página falla todo: no devuelve la primera', async () => {
    const pagina = vi.fn(async (desde: number) =>
      desde === 0
        ? { data: Array<number>(TAMANO_DE_PAGINA).fill(0), error: null, status: 200 }
        : { data: null, error: { code: '57014', message: 'x' }, status: 500 }
    )
    await expect(traerTodo(pagina)).rejects.toMatchObject({ code: '57014' })
  })
})

describe('conIntento', () => {
  it('reintentar lo mismo conserva id y hora; lo nuevo y lo ya guardado cambian de id', async () => {
    const abiertos = new Map<string, Intento>()
    const vistos: Intento[] = []
    const intentar = (contenido: unknown, falla = false) =>
      conIntento(abiertos, contenido, async (intento) => {
        vistos.push(intento)
        if (falla) throw new Error('sin respuesta')
      })
    await expect(intentar({ a: 1 }, true)).rejects.toThrow('sin respuesta')
    await intentar({ a: 2 })
    await intentar({ a: 1 })
    await intentar({ a: 1 })
    const [fallido, otro, reintento, repeticion] = vistos
    expect(reintento).toEqual(fallido)
    expect(new Set([fallido.id, otro.id, repeticion.id]).size).toBe(3)
  })

  it('dos toques seguidos comparten el id', async () => {
    const ids: string[] = []
    const abiertos = new Map<string, Intento>()
    const tocar = () => conIntento(abiertos, 'x', async ({ id }) => void ids.push(id))
    await Promise.all([tocar(), tocar()])
    expect(ids[0]).toBe(ids[1])
  })
})

it('objetivoVigente toma el último que empezó ese día o antes', () => {
  const lista = ['2026-01-01', '2026-03-01', '2026-02-01'].map(
    (vigente_desde) => ({ vigente_desde }) as Objetivo
  )
  expect(objetivoVigente(lista, '2026-02-28')?.vigente_desde).toBe('2026-02-01')
  expect(objetivoVigente(lista, '2026-03-01')?.vigente_desde).toBe('2026-03-01')
  expect(objetivoVigente(lista, '2025-12-31')).toBeNull()
})

describe('repetir', () => {
  const registro = (nombre: string, ids: (string | null)[], gramos = 100) =>
    ({
      id: `${nombre}-${gramos}`,
      nombre,
      momento: 'cena',
      tipo: 'detallado',
      comida_id: null,
      items: ids.map((alimento_id) => ({ alimento_id, gramos, cantidad: 1, porcion_nombre: null })),
    }) as unknown as Registro

  it('de los iguales queda el primero, y no ofrece lo que ya no se puede calcular', () => {
    const lista = [
      registro('Guiso', ['a', 'b'], 200),
      registro('guiso', ['b', 'a'], 150),
      registro('Guiso', ['a']),
      registro('Tarta', [null]),
    ]
    expect(sinRepetidos(lista, 8).map((r) => r.id)).toEqual(['Guiso-200', 'Guiso-100'])
    expect(sinRepetidos(lista, 1)).toHaveLength(1)
  })

  it('con un alimento borrado falla con motivo, no registra de menos', () => {
    expect(() => entradaDesdeRegistro(registro('Tarta', ['a', null]))).toThrow(
      'alimento_no_disponible'
    )
  })
})
