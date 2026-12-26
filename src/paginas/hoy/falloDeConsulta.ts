import type { CausaError } from '@/components/estado-error'
import { causaDeError } from '@/lib/causa-de-error'

/** Lo que hace falta de una consulta de react-query para elegir entre sus estados. */
export interface EstadoDeConsulta<T> {
  data: T | undefined
  error: unknown
  isError: boolean
  fetchStatus: 'fetching' | 'paused' | 'idle'
  refetch: () => unknown
}

/** Por qué no hay datos, o `null` si los hay o están en camino. Sin conexión la consulta queda en pausa y no da error. */
export function falloDeConsulta(consulta: EstadoDeConsulta<unknown>): CausaError | null {
  if (consulta.data !== undefined) return null
  if (consulta.fetchStatus === 'paused') return 'sin-conexion'
  return consulta.isError ? causaDeError(consulta.error) : null
}

/** Dos consultas que se muestran juntas: hay datos cuando llegaron las dos, y reintentar pide la que falta. */
export function juntarConsultas<A, B>(
  a: EstadoDeConsulta<A>,
  b: EstadoDeConsulta<B>
): EstadoDeConsulta<[A, B]> {
  const pausada = [a, b].some((c) => c.data === undefined && c.fetchStatus === 'paused')
  return {
    data: a.data !== undefined && b.data !== undefined ? [a.data, b.data] : undefined,
    error: a.error ?? b.error,
    isError: a.isError || b.isError,
    fetchStatus: pausada ? 'paused' : a.fetchStatus,
    refetch: () => {
      for (const c of [a, b]) if (c.data === undefined) void c.refetch()
    },
  }
}
