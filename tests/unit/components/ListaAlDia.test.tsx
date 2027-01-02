import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import ListaAlDia from '@/components/sesion/ListaAlDia'
import { Toaster } from '@/components/ui/sonner'
import { motorDe } from '@/datos/lista/motor'
import { estaEscribiendo } from '@/hooks/estaEscribiendo'
import { borrarCopias } from '@/lib/almacen-local'
import { ProveedorTema } from '@/lib/proveedor-tema'
import { crearItem, crearServer } from '../compras/_server'

const { server, base } = crearServer()
vi.mock('@/datos/lista/base', async (original) => ({
  ...(await original<typeof import('@/datos/lista/base')>()),
  exigirLaCuenta: (...a: [string]) => base.exigirLaCuenta(...a),
  traerLista: () => base.traerLista(),
  subirCambio: (...a: Parameters<typeof base.subirCambio>) => base.subirCambio(...a),
}))

beforeEach(() => {
  server.items = [crearItem('a')]
})
afterEach(() => {
  vi.restoreAllMocks()
  borrarCopias()
})

it('sin conexión y sin espacio: avisa que no se cierre la app, y no deja recargarla hasta subir el cambio', async () => {
  render(
    <ProveedorTema persistir={false}>
      <QueryClientProvider client={new QueryClient()}>
        <ListaAlDia cuenta="ana" />
        <Toaster />
      </QueryClientProvider>
    </ProveedorTema>
  )
  const motor = motorDe('ana')
  await waitFor(() => expect(motor.ver().items).toHaveLength(1))
  server.red = false
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('lleno', 'QuotaExceededError')
  })
  act(() => motor.anotar({ tipo: 'quitar', item: 'a' }))
  expect(await screen.findByText(/No cierres la app/)).toBeVisible()
  expect(estaEscribiendo()).toBe(true)

  server.red = true
  await act(() => motor.sincronizar())
  await waitFor(() => expect(screen.queryByText(/No cierres la app/)).toBeNull())
  expect(server.recibidos).toHaveLength(1)
  expect(estaEscribiendo()).toBe(false)
})
