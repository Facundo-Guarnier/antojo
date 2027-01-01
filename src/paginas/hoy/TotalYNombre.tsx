import { escribirKcal } from '@/components/alimentos/cantidades'
import { Campo } from '@/components/campo'
import type { Totales } from '@/lib/nutricion'

interface Props {
  /** `null` si todavía no hay nada que sumar. */
  totales: Totales | null
  nombre: string
  errorDelNombre?: string
  onNombre: (nombre: string) => void
  ocultarNumeros: boolean
}

/** La suma de lo que se está por registrar y el nombre con el que queda anotado. */
export function TotalYNombre({ totales, nombre, errorDelNombre, onNombre, ocultarNumeros }: Props) {
  return (
    <>
      {ocultarNumeros || !totales ? null : (
        <p className="px-1 text-m3-body-md text-on-surface-variant">
          En total, {escribirKcal(totales.kcal.valor)}
          {totales.kcal.valor !== null && totales.kcal.parcial
            ? ' (parcial: falta algún dato)'
            : null}
        </p>
      )}
      <Campo
        etiqueta="Nombre"
        apoyo="Para encontrarla después."
        autoComplete="off"
        value={nombre}
        error={errorDelNombre}
        onChange={(e) => onNombre(e.target.value)}
      />
    </>
  )
}
