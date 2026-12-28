import { describe, expect, it } from 'vitest'
import { diasDeLaSemana, lunesDe } from '@/lib/semana'

describe('la semana', () => {
  it.each([
    ['un lunes', '2026-03-09', '2026-03-09'],
    ['un domingo es de la que termina', '2026-03-15', '2026-03-09'],
    ['cruza el mes', '2026-04-01', '2026-03-30'],
    ['cruza el año', '2027-01-03', '2026-12-28'],
  ])('%s', (_caso, dia, lunes) => {
    expect(lunesDe(dia)).toBe(lunes)
  })

  it('son siete días seguidos, de lunes a domingo, aunque cambie el año', () => {
    expect(diasDeLaSemana('2026-12-28')).toEqual([
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
    ])
  })

  it('una fecha que no existe falla, no devuelve otra', () => {
    expect(() => lunesDe('2026-02-31')).toThrow('Fecha inválida')
  })
})
