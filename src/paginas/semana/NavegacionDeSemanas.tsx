import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useRef } from 'react'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { sumarDias } from '@/lib/dia'
import { lunesDe } from '@/lib/semana'
import { PRIMER_LUNES, rangoDeLaSemana, ULTIMO_LUNES } from '@/paginas/semana/semanaDeLaVista'

interface Props {
  lunes: string
  hoy: string
  onLunes: (lunes: string) => void
}

/** Una semana para atrás, una para adelante o la actual. */
export function NavegacionDeSemanas({ lunes, hoy, onLunes }: Props) {
  const anterior = useRef<HTMLButtonElement>(null)
  const actual = lunesDe(hoy)
  return (
    <nav aria-label="Semana" className="flex flex-wrap items-center gap-1">
      <div className="flex min-w-0 items-center gap-1">
        <IconButton
          ref={anterior}
          className="size-12"
          aria-label="Semana anterior"
          disabled={lunes <= PRIMER_LUNES}
          onClick={() => onLunes(sumarDias(lunes, -7))}
        >
          <ChevronLeft aria-hidden="true" />
        </IconButton>
        <p aria-live="polite" className="min-w-0 text-m3-title-sm">
          {rangoDeLaSemana(lunes, hoy)}
        </p>
        <IconButton
          className="size-12"
          aria-label="Semana siguiente"
          disabled={lunes >= ULTIMO_LUNES}
          onClick={() => onLunes(sumarDias(lunes, 7))}
        >
          <ChevronRight aria-hidden="true" />
        </IconButton>
      </div>
      {lunes === actual ? null : (
        <Button
          variant="text"
          size="lg"
          className="px-4"
          onClick={() => {
            // Este botón se va: el foco pasa a uno que queda.
            anterior.current?.focus()
            onLunes(actual)
          }}
        >
          Esta semana
        </Button>
      )}
    </nav>
  )
}
