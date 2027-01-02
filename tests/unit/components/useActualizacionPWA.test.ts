import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useActualizacionPWA } from '@/hooks/useActualizacionPWA'

const recargar = vi.fn()
const mandar = vi.fn()
let sw: EventTarget

beforeEach(() => {
  vi.useFakeTimers()
  const waiting = { state: 'installed', postMessage: mandar }
  const registro = Object.assign(new EventTarget(), { waiting, update: () => Promise.resolve() })
  sw = Object.assign(new EventTarget(), { controller: {}, ready: Promise.resolve(registro) })
  vi.stubGlobal('navigator', { serviceWorker: sw })
  vi.stubGlobal('location', { reload: recargar })
})
afterEach(() => {
  // Antes de sacar el navegador de mentira: al desmontar todavía lo usa.
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

async function actualizar() {
  const { result } = renderHook(() => useActualizacionPWA())
  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(result.current.hayActualizacion).toBe(true)
  act(() => result.current.aplicar())
  expect(mandar).toHaveBeenCalledWith({ type: 'SKIP_WAITING' })
  expect(recargar).not.toHaveBeenCalled()
}

it('recarga una sola vez cuando la versión nueva toma el control', async () => {
  await actualizar()
  sw.dispatchEvent(new Event('controllerchange'))
  await vi.advanceTimersByTimeAsync(10_000)
  expect(recargar).toHaveBeenCalledTimes(1)
})

it('si el navegador no cambia de versión, recarga igual', async () => {
  await actualizar()
  await vi.advanceTimersByTimeAsync(5_000)
  expect(recargar).toHaveBeenCalledTimes(1)
})
