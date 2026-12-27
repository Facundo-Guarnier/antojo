import { expect, it, vi } from 'vitest'
import { crearClienteDeConsultas } from '@/lib/consultas'

it.each([{ code: '42501' }, { code: 'PGRST301' }, { status: 403 }])(
  'no insiste con un «no» de la base: %o',
  async (error) => {
    const queryFn = vi.fn().mockRejectedValue(error)
    await expect(
      crearClienteDeConsultas().fetchQuery({
        queryKey: ['x'],
        queryFn,
        retry: crearClienteDeConsultas().getDefaultOptions().queries?.retry,
        retryDelay: 0,
      })
    ).rejects.toBe(error)
    expect(queryFn).toHaveBeenCalledTimes(1)
  }
)

it('con un error pasajero reintenta dos veces', async () => {
  const queryFn = vi.fn().mockRejectedValue(new Error('red'))
  await expect(
    crearClienteDeConsultas().fetchQuery({
      queryKey: ['x'],
      queryFn,
      retry: crearClienteDeConsultas().getDefaultOptions().queries?.retry,
      retryDelay: 0,
    })
  ).rejects.toThrow('red')
  expect(queryFn).toHaveBeenCalledTimes(3)
})
