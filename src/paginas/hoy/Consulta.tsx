import type { ReactNode } from 'react'
import { EstadoError } from '@/components/estado-error'
import { falloDeConsulta, type EstadoDeConsulta } from '@/paginas/hoy/falloDeConsulta'

interface Props<T> {
  consulta: EstadoDeConsulta<T>
  /** El título del error: qué no se pudo traer. */
  siFalla: string
  /** Con la forma de lo que va a venir. */
  cargando: ReactNode
  /** Con los datos: acá se decide también el vacío. */
  children: (datos: T) => ReactNode
}

/** Cargando, error o los datos, en ese orden. Si falla al actualizar, quedan los datos que ya estaban. */
export function Consulta<T>({ consulta, siFalla, cargando, children }: Props<T>) {
  if (consulta.data !== undefined) return children(consulta.data)
  const fallo = falloDeConsulta(consulta)
  if (fallo) {
    return (
      <EstadoError
        className="py-8"
        causa={fallo}
        mensaje={siFalla}
        onReintentar={() => void consulta.refetch()}
      />
    )
  }
  return (
    <div aria-busy="true">
      <p role="status" className="sr-only">
        Cargando…
      </p>
      {cargando}
    </div>
  )
}
