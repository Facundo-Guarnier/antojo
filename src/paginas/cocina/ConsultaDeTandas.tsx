import type { ReactNode } from 'react'
import { EsqueletoLista } from '@/components/esqueleto-lista'
import { useTandas, type Tanda } from '@/datos/tandas'
import { AvisoConReintento } from '@/paginas/hoy/AvisoConReintento'
import { useFalloConReintento } from '@/paginas/hoy/useFalloConReintento'

interface Props {
  /** A dónde va el foco si estaba en el aviso y llegaron los datos. */
  destino: () => HTMLElement | null
  children: (tandas: Tanda[]) => ReactNode
}

/** Las sobras, que acompañan a otra lista: si fallan se dice en una línea, y sin ninguna no ocupan lugar. */
export function ConsultaDeTandas({ destino, children }: Props) {
  const tandas = useTandas()
  const { fallo, reintentando } = useFalloConReintento(tandas)
  if (tandas.data) return tandas.data.length > 0 ? children(tandas.data) : null
  if (fallo) {
    return (
      <AvisoConReintento
        texto="No pudimos traer lo que tenés cocinado."
        reintentando={reintentando}
        onReintentar={() => void tandas.refetch()}
        destino={destino}
      />
    )
  }
  return (
    <div aria-busy="true">
      <p role="status" className="sr-only">
        Cargando lo que tenés cocinado…
      </p>
      <EsqueletoLista filas={1} />
    </div>
  )
}
