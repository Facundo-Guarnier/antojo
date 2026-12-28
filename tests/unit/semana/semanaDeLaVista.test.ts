import { describe, expect, it } from 'vitest'
import {
  enumerarDias,
  leerSemana,
  rangoDeLaSemana,
  tituloDeLaSemana,
} from '@/paginas/semana/semanaDeLaVista'

const HOY = '2026-03-10'

describe('leerSemana', () => {
  it.each([
    ['un lunes', '2026-03-16', '2026-03-16'],
    ['otro día: el lunes de su semana', '2026-03-22', '2026-03-16'],
    ['sin parámetro', null, '2026-03-09'],
    ['algo que no es una fecha', 'mañana', '2026-03-09'],
    ['una fecha que no existe', '2026-02-31', '2026-03-09'],
    ['un año a medio escribir', '0202-03-10', '2026-03-09'],
    ['un año que no entra', '9999-12-31', '2026-03-09'],
  ])('%s', (_, texto, lunes) => expect(leerSemana(texto, HOY)).toBe(lunes))
})

it('escribe el rango dentro de un mes, entre dos y en otro año', () => {
  expect(rangoDeLaSemana('2026-03-09', HOY)).toBe('9 al 15 de marzo')
  expect(rangoDeLaSemana('2026-03-30', HOY)).toBe('30 de marzo al 5 de abril')
  expect(rangoDeLaSemana('2026-12-28', HOY)).toBe('28 de diciembre al 3 de enero de 2027')
})

it('nombra las semanas cercanas', () => {
  const titulos = ['2026-03-02', '2026-03-09', '2026-03-16', '2026-03-23'].map((l) =>
    tituloDeLaSemana(l, HOY)
  )
  expect(titulos).toEqual(['La semana pasada', 'Esta semana', 'La semana que viene', 'Semana'])
})

it('enumera los días en orden', () =>
  expect(enumerarDias(['2026-03-13', '2026-03-09', '2026-03-12'])).toBe(
    'lunes 9, jueves 12 y viernes 13'
  ))
