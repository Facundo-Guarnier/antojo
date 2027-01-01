import { X } from 'lucide-react'
import { useId, type ReactNode } from 'react'
import { TACTIL } from '@/components/eventos/tactil'
import { Button } from '@/components/ui/button'
import { cardVariants } from '@/components/ui/card'
import { IconButton } from '@/components/ui/icon-button'
import { cn } from '@/lib/utils'

interface Props {
  fragmento: string | null
  /** `null` mientras ya se está buscando. */
  onBuscar: (() => void) | null
  onQuitar: () => void
  /** El buscador, cuando está abierto. */
  children: ReactNode
}

/** Algo del texto que no se encontró entre los alimentos. Se busca a mano o se saca: no se inventa. */
export function AlimentoSinEncontrar({ fragmento, onBuscar, onQuitar, children }: Props) {
  const id = useId()
  const que = fragmento ? `«${fragmento}»` : 'un alimento'
  return (
    <li
      tabIndex={-1}
      aria-labelledby={id}
      className={cn(
        cardVariants({ variant: 'tonal' }),
        'flex flex-col gap-2 py-2 pr-2 pl-4 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-hidden'
      )}
    >
      <div className="flex items-center gap-2">
        <p id={id} className="min-w-0 flex-1 text-m3-title-sm wrap-anywhere">
          No encontramos {que}
        </p>
        <IconButton
          className={`relative ${TACTIL}`}
          aria-label={`Quitar ${que}`}
          onClick={onQuitar}
        >
          <X aria-hidden="true" />
        </IconButton>
      </div>
      {onBuscar ? (
        <Button
          type="button"
          variant="tonal"
          size="lg"
          className="self-start"
          aria-label={`Buscar ${que}`}
          onClick={onBuscar}
        >
          Buscar
        </Button>
      ) : null}
      {children}
    </li>
  )
}
