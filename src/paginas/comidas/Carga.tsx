import type { UseQueryResult } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { EsqueletoLista } from '@/components/esqueleto-lista'
import { EstadoError } from '@/components/estado-error'
import { causaDeError } from '@/lib/causa-de-error'

interface Props<T> {
  consulta: Pick<UseQueryResult<T>, 'data' | 'error' | 'isError' | 'fetchStatus' | 'refetch'>
  /** El título si falla: «No pudimos traer tus comidas». */
  siFalla: string
  filas?: number
  children: (datos: T) => ReactNode
}

/** Cargando, error o datos, en ese orden. El vacío lo decide quien recibe los datos, que sabe qué ofrecer. */
export function Carga<T>({ consulta, siFalla, filas = 4, children }: Props<T>) {
  const { data, error, isError, fetchStatus, refetch } = consulta
  // Con datos de antes, un fallo al actualizarlos no los saca de la pantalla.
  if (data !== undefined) return children(data)
  // Sin conexión la consulta queda en pausa y no avisa: sin esto cargaría para siempre.
  const enPausa = fetchStatus === 'paused'
  if (isError || enPausa) {
    return (
      <EstadoError
        className="py-12"
        causa={enPausa ? 'sin-conexion' : causaDeError(error)}
        mensaje={siFalla}
        onReintentar={() => void refetch()}
      />
    )
  }
  return (
    <>
      <p role="status" className="sr-only">
        Cargando…
      </p>
      <EsqueletoLista filas={filas} />
    </>
  )
}
