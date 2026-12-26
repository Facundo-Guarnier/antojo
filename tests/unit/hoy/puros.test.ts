import { describe, expect, it } from 'vitest'
import { leerHora, momentoPropuesto, resolverCuando } from '@/paginas/hoy/cuando'
import { nombrePropuesto } from '@/paginas/hoy/describirRegistro'
import { fechaLarga, leerDia, nombreDelDia } from '@/paginas/hoy/diaDeLaVista'
import { horasDeSueno, leer, unasKcal, unasNotas } from '@/paginas/hoy/formularios'

const BA = 'America/Argentina/Buenos_Aires'
/** 10 de marzo de 2026, a las 14:20 de Buenos Aires. */
const AHORA = new Date(Date.UTC(2026, 2, 10, 17, 20))
const sinTocar = {
  dia: '2026-03-10',
  zona: BA,
  esHoy: true,
  referencia: AHORA,
  ahora: AHORA,
  momento: null,
  hora: null,
}

describe('el momento y la hora que se proponen', () => {
  it.each([
    ['03:59', 'cena'],
    ['04:00', 'desayuno'],
    ['11:00', 'almuerzo'],
    ['16:00', 'merienda'],
    ['19:30', 'cena'],
  ])('a las %s, %s', (hora, momento) => {
    expect(momentoPropuesto(hora)).toBe(momento)
  })

  it('hoy, sin tocar nada, es la hora en que se abrió, aunque pase el rato', () => {
    const masTarde = new Date(AHORA.getTime() + 3 * 3_600_000)
    expect(resolverCuando({ ...sinTocar, ahora: masTarde })).toEqual({
      momento: 'almuerzo',
      hora: '14:20',
      comido_en: AHORA.toISOString(),
    })
  })

  it('un momento que ya pasó propone su hora; uno que no llegó, la actual', () => {
    expect(resolverCuando({ ...sinTocar, momento: 'desayuno' })).toEqual({
      momento: 'desayuno',
      hora: '09:00',
      comido_en: '2026-03-10T12:00:00.000Z',
    })
    expect(resolverCuando({ ...sinTocar, momento: 'cena' })).toEqual({
      momento: 'cena',
      hora: '14:20',
      comido_en: AHORA.toISOString(),
    })
  })

  it('en otro día nunca manda la hora de ahora, y la madrugada cae en el día siguiente del calendario', () => {
    const ayer = { ...sinTocar, dia: '2026-03-09', esHoy: false }
    expect(resolverCuando(ayer).comido_en).toBe('2026-03-09T16:00:00.000Z')
    expect(resolverCuando({ ...ayer, hora: '01:30' })).toMatchObject({
      momento: 'cena',
      comido_en: '2026-03-10T04:30:00.000Z',
    })
  })

  it('cambiar la hora cambia el momento, salvo que ya se haya elegido', () => {
    expect(resolverCuando({ ...sinTocar, hora: '08:00' }).momento).toBe('desayuno')
    expect(resolverCuando({ ...sinTocar, hora: '08:00', momento: 'colacion' }).momento).toBe(
      'colacion'
    )
  })

  it('no acepta el futuro ni una hora vacía', () => {
    expect(leerHora('2026-03-10', '14:20', BA, AHORA).error).toBeUndefined()
    expect(leerHora('2026-03-10', '14:21', BA, AHORA).error).toMatch(/todavía no pasó/)
    expect(leerHora('2026-03-10', '01:00', BA, AHORA).error).toMatch(/día anterior/)
    expect(leerHora('2026-03-10', '', BA, AHORA).error).toBe('Poné la hora.')
  })
})

describe('el día de la dirección', () => {
  it('acepta un día que existe y ya llegó', () => {
    expect(leerDia('2026-03-10', '2026-03-10')).toBe('2026-03-10')
    for (const malo of [null, '', 'ayer', '2026-02-31', '2026-03-11', '0002-03-10']) {
      expect(leerDia(malo, '2026-03-10')).toBeNull()
    }
  })

  it('lo nombra, con el año solo si es otro', () => {
    expect(nombreDelDia('2026-03-09', '2026-03-10')).toBe('ayer')
    expect(fechaLarga('2026-03-01', '2026-03-10')).not.toContain('2026')
    expect(fechaLarga('2025-12-31', '2026-01-01')).toContain('2025')
  })
})

describe('lo que se escribe a mano', () => {
  it('las calorías vacías quedan sin dato, y 0 es un dato', () => {
    expect(leer(unasKcal, '  ').valor).toBeNull()
    expect(leer(unasKcal, '0').valor).toBe(0)
    expect(leer(unasKcal, '1.500').error).toMatch(/punto de miles/)
    expect(leer(unasKcal, '-3').error).toBeDefined()
  })

  it('las horas de sueño aceptan coma, punto y reloj', () => {
    expect(leer(horasDeSueno, '7,5').valor).toBe(7.5)
    expect(leer(horasDeSueno, '7:20').valor).toBe(7.33)
    expect(leer(horasDeSueno, '').valor).toBeNull()
    expect(leer(horasDeSueno, '25').error).toMatch(/entre 0 y 24/)
  })

  it('borrar las notas las guarda vacías', () => {
    expect(leer(unasNotas, ' \n').valor).toBeNull()
    expect(leer(unasNotas, 'a'.repeat(2001)).error).toBeDefined()
  })
})

it('propone un nombre corto con lo que hay en la lista', () => {
  expect(nombrePropuesto(['Arroz blanco, cocido', 'Huevo duro'])).toBe('Arroz blanco y Huevo duro')
  expect(nombrePropuesto(['Pan, francés', 'Pan, integral'])).toBe('Pan')
  expect(nombrePropuesto(['A', 'B', 'C', 'D'])).toBe('A, B y 2 más')
  expect(nombrePropuesto([])).toBe('')
})
