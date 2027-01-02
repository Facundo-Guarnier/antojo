import { Check, Plus } from 'lucide-react'
import { useCallback } from 'react'
import { cardVariants } from '@/components/ui/card'
import { Spinner } from '@/components/ui/circular-progress'
import { ListItem } from '@/components/ui/list-item'
import { cn } from '@/lib/utils'

interface Opcion {
  id: string
  nombre: string
  detalle: string
  elegir: () => void
}

interface Props {
  titulo: string
  opciones: Opcion[]
  /** El id de la que se está guardando. */
  guardando: string | null
  /** El id de la que recibe el foco al aparecer. */
  enfocar?: string
  /** El id de la elegida ahora, si se está cambiando. */
  actual?: string | null
  /** El detalle sigue en otra línea en vez de cortarse. */
  detalleEntero?: boolean
}

/** Cosas para elegir con un toque. Sin ninguna no ocupa lugar. */
export function Opciones({ titulo, opciones, guardando, enfocar, actual, detalleEntero }: Props) {
  const recibirElFoco = useCallback((opcion: HTMLElement | null) => opcion?.focus(), [])
  if (opciones.length === 0) return null
  return (
    <section aria-label={titulo}>
      <h3 className="mb-2 text-m3-title-sm">{titulo}</h3>
      <ul
        className={cn(
          cardVariants({ variant: 'tonal' }),
          'divide-y divide-outline-variant overflow-hidden'
        )}
      >
        {opciones.map(({ id, nombre, detalle, elegir }) => (
          <li key={id}>
            <ListItem
              ref={id === enfocar ? recibirElFoco : undefined}
              className="focus-visible:ring-inset"
              headline={
                <span className="block wrap-break-word whitespace-normal">
                  {nombre}
                  {id === actual ? <span className="sr-only">, la actual</span> : null}
                </span>
              }
              supporting={
                detalleEntero ? (
                  <span className="block wrap-break-word whitespace-normal">{detalle}</span>
                ) : (
                  detalle
                )
              }
              aria-disabled={guardando !== null}
              aria-busy={guardando === id}
              trailing={
                guardando === id ? (
                  <Spinner />
                ) : id === actual ? (
                  <Check className="size-5" aria-hidden="true" />
                ) : (
                  <Plus className="size-5" aria-hidden="true" />
                )
              }
              onClick={elegir}
            />
          </li>
        ))}
      </ul>
    </section>
  )
}
