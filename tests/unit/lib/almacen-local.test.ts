import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  alBorrarCopias,
  borrarCopias,
  cambiosSinSubir,
  claveDeLaCopia,
  cuentaConCopia,
  escribir,
  hayCambiosSoloEnMemoria,
  leer,
  marcarSesion,
  prefijoDeCambios,
} from '@/lib/almacen-local'
import { esFalloDeRed } from '@/lib/fallo-de-red'

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

it('con cambios sin subir también hay algo para mostrar', () => {
  expect(cuentaConCopia()).toBeNull()
  escribir(`${prefijoDeCambios('ana')}1-x`, '{}')
  expect(cuentaConCopia()).toBe('ana')
  expect(cambiosSinSubir('ana')).toBe(1)
  expect(cambiosSinSubir('an')).toBe(0)
})

it('con la sesión cerrada no la ofrece, y no la pierde', () => {
  escribir(claveDeLaCopia('ana'), '{}')
  marcarSesion(true)
  expect(cuentaConCopia()).toBeNull()
  marcarSesion(false)
  expect(cuentaConCopia()).toBe('ana')
})

it('borra solo lo suyo, y avisa; con `salvo` deja la de esa cuenta y no avisa', () => {
  const avisar = vi.fn()
  const dejar = alBorrarCopias(avisar)
  localStorage.setItem('tema', 'oscuro')
  escribir(claveDeLaCopia('ana'), '{}')
  escribir(claveDeLaCopia('beto'), '{}')
  borrarCopias({ salvo: 'ana' })
  expect(Object.keys(localStorage).sort()).toEqual([claveDeLaCopia('ana'), 'tema'].sort())
  expect(avisar).not.toHaveBeenCalled()
  borrarCopias()
  expect(Object.keys(localStorage)).toEqual(['tema'])
  expect(avisar).toHaveBeenCalledWith(false)
  dejar()
})

it('sin espacio en el dispositivo, lo guarda mientras la página siga abierta', () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('lleno', 'QuotaExceededError')
  })
  escribir(claveDeLaCopia('ana'), 'x')
  expect(leer(claveDeLaCopia('ana'))).toBe('x')
  expect(cuentaConCopia()).toBe('ana')
  // La copia se puede volver a pedir; un cambio sin subir, no.
  expect(hayCambiosSoloEnMemoria()).toBe(false)
  escribir(`${prefijoDeCambios('ana')}1-x`, '{}')
  expect(hayCambiosSoloEnMemoria()).toBe(true)
  borrarCopias()
  expect(cuentaConCopia()).toBeNull()
  expect(hayCambiosSoloEnMemoria()).toBe(false)
})

it('una respuesta del server no es un fallo de red', () => {
  expect(esFalloDeRed(new TypeError('Failed to fetch'))).toBe(true)
  expect(esFalloDeRed(new TypeError('Load failed'))).toBe(true)
  expect(esFalloDeRed(new Error('cuenta respondió 503 al renovar'))).toBe(false)
  expect(esFalloDeRed(Object.assign(new Error('fetch'), { status: 401 }))).toBe(false)
  expect(esFalloDeRed(null)).toBe(false)
})
