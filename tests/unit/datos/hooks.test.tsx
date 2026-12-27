import { QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, expect, it, vi } from 'vitest'
import { claves } from '@/datos/claves'
import { useBorrarAlimento } from '@/datos/alimentos'
import { useBorrarMisDatos } from '@/datos/mis-datos'
import { useRegistrarComida, useRegistrosDelDia, useTotalesDelDia } from '@/datos/registros'
import { crearClienteDeConsultas } from '@/lib/consultas'
import { SesionContexto, type Sesion } from '@/lib/sesion'

const { pedir } = vi.hoisted(() => ({ pedir: vi.fn<(url: string, cuerpo: unknown) => Response>() }))

// supabase-js de verdad, con la red simulada.
vi.mock('@/lib/supabase', async () => {
  const { createClient } = await import('@supabase/supabase-js')
  return {
    supabase: createClient('http://base.prueba', 'clave', {
      db: { schema: 'antojo' },
      auth: { persistSession: false },
      global: {
        fetch: async (url, opciones) =>
          pedir(String(url), opciones?.body ? JSON.parse(String(opciones.body)) : undefined),
      },
    }),
  }
})

const consultas = crearClienteDeConsultas()
const sesion = { usuario: { id: 'ana', email: 'ana@ejemplo.com' } } as unknown as Sesion
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={consultas}>
    <SesionContexto.Provider value={sesion}>{children}</SesionContexto.Provider>
  </QueryClientProvider>
)

beforeEach(() => {
  consultas.clear()
  pedir.mockReset()
})

const COMIDA = {
  momento: 'cena' as const,
  nombre: 'Guiso inventado',
  items: [{ alimento_id: 'a1', gramos: 150 }],
}

it('si se pierde la respuesta, el reintento manda el mismo id y la misma hora', async () => {
  pedir.mockImplementationOnce(() => {
    throw new TypeError('Failed to fetch')
  })
  pedir.mockImplementation((_url, cuerpo) =>
    Response.json({ id: (cuerpo as { p: { id: string } }).p.id, dia: '2026-03-10', repetido: true })
  )
  const { result } = renderHook(() => useRegistrarComida(), { wrapper })
  await act(async () => {
    await expect(result.current.mutateAsync(COMIDA)).rejects.toThrow()
  })
  await act(async () => void (await result.current.mutateAsync(COMIDA)))
  await act(async () => void (await result.current.mutateAsync(COMIDA)))
  const enviados = pedir.mock.calls.map(([, cuerpo]) => (cuerpo as { p: { id: string } }).p)
  expect(enviados[1]).toEqual(enviados[0])
  expect(enviados[2].id).not.toBe(enviados[0].id)
})

it('un error de lectura llega como error, no como día vacío', async () => {
  pedir.mockImplementation(() =>
    Response.json({ code: '42501', message: 'permission denied' }, { status: 403 })
  )
  const { result } = renderHook(() => useRegistrosDelDia('2026-03-10'), { wrapper })
  await waitFor(() => expect(result.current.isError).toBe(true))
  expect(result.current.data).toBeUndefined()
  expect(pedir).toHaveBeenCalledTimes(1)
})

it('la lista y los totales del día comparten un solo pedido', async () => {
  pedir.mockImplementation(() =>
    Response.json([{ id: 'r1', items: [{ kcal: 100 }, { kcal: null }] }])
  )
  const { result } = renderHook(
    () => [useRegistrosDelDia('2026-03-10'), useTotalesDelDia('2026-03-10')] as const,
    { wrapper }
  )
  await waitFor(() => expect(result.current[1].data?.kcal.valor).toBe(100))
  expect(result.current[1].data?.kcal.parcial).toBe(true)
  expect(pedir).toHaveBeenCalledTimes(1)
})

it('borrar un alimento deja viejo lo registrado y lo reciente: ya no se pueden repetir', async () => {
  pedir.mockImplementation(() => Response.json([{ id: 'a1' }]))
  const usan = [claves.registrosDelDia('ana', '2026-03-10'), claves.recientesDe('ana', 'cena')]
  for (const clave of usan) consultas.setQueryData(clave, [])
  const { result } = renderHook(() => useBorrarAlimento(), { wrapper })
  await act(async () => void (await result.current.mutateAsync('a1')))
  for (const clave of usan) expect(consultas.getQueryState(clave)?.isInvalidated).toBe(true)
})

it('borrar todo saca los datos de la caché y vuelve a pedir el consentimiento', async () => {
  pedir.mockImplementation(() => new Response(null, { status: 204 }))
  consultas.setQueryData(claves.consentimiento('ana'), true)
  consultas.setQueryData(claves.dia('ana', '2026-03-10'), { notas: 'x' })
  const { result } = renderHook(() => useBorrarMisDatos(), { wrapper })
  await act(async () => result.current.mutateAsync())
  expect(consultas.getQueryData(claves.consentimiento('ana'))).toBe(false)
  expect(consultas.getQueryData(claves.dia('ana', '2026-03-10'))).toBeUndefined()
})
