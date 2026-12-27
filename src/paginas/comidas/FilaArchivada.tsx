import { Button } from '@/components/ui/button'
import { cardVariants } from '@/components/ui/card'
import { cn } from '@/lib/utils'

interface Props {
  nombre: string
  detalle?: string
  onRecuperar: () => void
  onBorrar: () => void
}

/** Una comida o un alimento archivado. Es un `<li>`: va adentro de una lista. */
export function FilaArchivada({ nombre, detalle, onRecuperar, onBorrar }: Props) {
  return (
    <li
      className={cn(
        cardVariants({ variant: 'tonal' }),
        'flex flex-wrap items-center justify-between gap-x-4 gap-y-2 p-4'
      )}
    >
      <div className="min-w-0">
        <p className="text-m3-title-md wrap-break-word">{nombre}</p>
        {detalle ? <p className="text-m3-body-md text-on-surface-variant">{detalle}</p> : null}
      </div>
      <div className="ml-auto flex gap-2">
        <Button
          variant="text"
          className="text-error"
          aria-label={`Borrar ${nombre}`}
          onClick={onBorrar}
        >
          Borrar
        </Button>
        <Button variant="tonal" aria-label={`Recuperar ${nombre}`} onClick={onRecuperar}>
          Recuperar
        </Button>
      </div>
    </li>
  )
}
