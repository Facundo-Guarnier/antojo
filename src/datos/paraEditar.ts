import type { UseQueryResult } from '@tanstack/react-query'
import { useState } from 'react'

/** Para la consulta de la que sale un formulario: la pide de nuevo al abrirlo, aunque la caché parezca al día. */
export const PARA_EDITAR = { refetchOnMount: 'always' } as const

type Consulta<T> = Pick<UseQueryResult<T>, 'data' | 'error' | 'isError' | 'fetchStatus' | 'refetch'>

/**
 * Un formulario guarda la fila entera: si arranca de la caché vieja, pisa lo que se guardó hace un momento o desde otro
 * dispositivo. Va con `PARA_EDITAR` y esconde los datos hasta que llegan los de ahora; si no llegan, queda el error. Una
 * vez abierto no los vuelve a esconder, para no cerrar lo que se está escribiendo.
 */
export function useAlDia<T>(consulta: Consulta<T>): Consulta<T> {
  const { data, error, isError, fetchStatus, refetch } = consulta
  const [abierto, setAbierto] = useState(false)
  const alDia = data !== undefined && !isError && fetchStatus === 'idle'
  if (alDia && !abierto) setAbierto(true)
  if (alDia || abierto) return consulta
  return {
    data: undefined,
    error,
    isError: isError && fetchStatus === 'idle',
    fetchStatus,
    refetch,
  }
}
