import { describe, expect, it } from 'vitest'
import { diaDeHoy, diaLogico, horaEnZona, instanteDelDia, sumarDias } from '@/lib/dia'
import { parsearInstante } from '@/lib/fechas'

const BA = 'America/Argentina/Buenos_Aires'
const NY = 'America/New_York'
const en = (texto: string) => parsearInstante(texto)!

describe('diaLogico', () => {
  it.each([
    ['03:59:59 es del día anterior', '2026-03-10T06:59:59Z', BA, '2026-03-09'],
    ['04:00 ya es del día', '2026-03-10T07:00:00Z', BA, '2026-03-10'],
    ['cambia de año', '2027-01-01T05:00:00Z', BA, '2026-12-31'],
    ['al este de Greenwich', '2026-03-09T19:00:00Z', 'Asia/Tokyo', '2026-03-10'],
    ['con media hora de diferencia', '2026-03-09T22:29:00Z', 'Asia/Kolkata', '2026-03-09'],
    // El 8 de marzo de 2026 Nueva York pasa de las 02:00 a las 03:00: restar 4 horas reales daría el día 7.
    ['el día que se adelanta la hora', '2026-03-08T08:30:00Z', NY, '2026-03-08'],
    ['antes del corte, ese mismo día', '2026-03-08T07:59:00Z', NY, '2026-03-07'],
    // El 1 de noviembre la 01:30 pasa dos veces.
    ['el día que se atrasa la hora', '2026-11-01T08:59:00Z', NY, '2026-10-31'],
    ['el corte, ese mismo día', '2026-11-01T09:00:00Z', NY, '2026-11-01'],
  ])('%s', (_nombre, instante, zona, dia) => {
    expect(diaLogico(en(instante), zona)).toBe(dia)
  })

  it('una zona que no existe falla, no da un día cualquiera', () => {
    expect(() => diaLogico(en('2026-03-10T07:00:00Z'), 'Marte/Olimpo')).toThrow(RangeError)
  })

  it('a las 02:00 hoy todavía es ayer', () => {
    expect(diaDeHoy(BA, en('2026-03-10T05:00:00Z'))).toBe('2026-03-09')
  })
})

describe('instanteDelDia', () => {
  it('la madrugada pertenece al día anterior', () => {
    expect(instanteDelDia('2026-03-10', '01:30', BA).toISOString()).toBe('2026-03-11T04:30:00.000Z')
    expect(instanteDelDia('2026-03-10', '21:00', BA).toISOString()).toBe('2026-03-11T00:00:00.000Z')
  })

  it.each([BA, NY, 'Europe/Madrid', 'Asia/Kolkata', 'Australia/Lord_Howe', 'UTC'])(
    'ida y vuelta en %s, también al cambiar la hora',
    (zona) => {
      for (const dia of ['2026-03-07', '2026-03-08', '2026-03-29', '2026-10-31', '2026-11-01']) {
        for (const hora of ['00:00', '03:59', '04:00', '12:15', '23:59']) {
          const instante = instanteDelDia(dia, hora, zona)
          expect([diaLogico(instante, zona), horaEnZona(instante, zona)]).toEqual([dia, hora])
        }
      }
    }
  )

  it('una hora que no existe ese día queda en el mismo día', () => {
    expect(diaLogico(instanteDelDia('2026-03-07', '02:30', NY), NY)).toBe('2026-03-07')
  })

  it('rechaza lo que no es una hora o una fecha', () => {
    expect(() => instanteDelDia('2026-03-10', '24:00', BA)).toThrow(RangeError)
    expect(() => instanteDelDia('2026-02-30', '10:00', BA)).toThrow(RangeError)
  })
})

it('sumarDias cruza meses y años', () => {
  expect(sumarDias('2026-12-31', 1)).toBe('2027-01-01')
  expect(sumarDias('2028-03-01', -1)).toBe('2028-02-29')
})
