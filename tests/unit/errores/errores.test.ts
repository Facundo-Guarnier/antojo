import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { configurarReporteDeErrores, reportarError, type ProveedorErrores } from '@/errores'

const proveedor = { nombre: 'falso', reportar: vi.fn() } satisfies ProveedorErrores
const consola = vi.fn()

beforeEach(() => {
  proveedor.reportar.mockReset()
  consola.mockReset()
  vi.spyOn(console, 'error').mockImplementation(consola)
  configurarReporteDeErrores(proveedor)
})
afterEach(() => {
  configurarReporteDeErrores(null)
  vi.restoreAllMocks()
})

/** Todo lo que salió, por el proveedor o por la consola. */
const loQueSalio = () => JSON.stringify([proveedor.reportar.mock.calls, consola.mock.calls])

describe('reportarError', () => {
  it('no deja salir comidas, notas ni sensaciones, vengan donde vengan', () => {
    const error = Object.assign(new Error('invalid input syntax: "milanesa napolitana"'), {
      name: 'PostgrestError',
      code: '22P02',
      details: 'Failing row contains (deseo, 4, me sentí hinchada)',
      hint: 'nota: cita con Ana',
    })
    error.stack = `PostgrestError: invalid input syntax: "milanesa napolitana"
at la cena me sentí hinchada (deseo.ts:4:1)
    at guardar (https://antojo.test/assets/hoy-a1b2.js?nota=milanesa:10:5)`
    reportarError(error, {
      donde: 'ruta /comidas?buscar=milanesa',
      componentes: '\n    at FormularioDeComida (https://antojo.test/a.js:1:1)\n    at div',
    })

    expect(loQueSalio()).not.toMatch(/milanesa|napolitana|hinchada|Ana|me sent|cita/i)
    expect(proveedor.reportar.mock.calls[0][0]).toMatchObject({
      tipo: 'PostgrestError',
      codigo: '22P02',
      donde: 'ruta /comidas',
      componentes: ['FormularioDeComida'],
    })
    expect(proveedor.reportar.mock.calls[0][0].pila).toContain('hoy-a1b2.js:10:5')
  })

  it('un código o un tipo que no tienen la forma esperada se descartan', () => {
    reportarError({ name: 'asado con papas', code: 'asado' }, { donde: 'raiz' })
    expect(loQueSalio()).not.toContain('asado')
    expect(proveedor.reportar.mock.calls[0][0].tipo).toBe('Error')
  })

  it('un texto lanzado como error tampoco sale', () => {
    reportarError('comí ravioles', { donde: 'raiz' })
    expect(loQueSalio()).not.toContain('ravioles')
  })

  it('sin proveedor igual queda en la consola', () => {
    configurarReporteDeErrores(null)
    reportarError(new Error('x'), { donde: 'raiz' })
    expect(consola).toHaveBeenCalledTimes(1)
  })

  it('si el proveedor tira, no lo propaga', () => {
    proveedor.reportar.mockImplementation(() => {
      throw new Error('se cayó')
    })
    expect(() => reportarError(new Error('x'), { donde: 'raiz' })).not.toThrow()
  })
})
