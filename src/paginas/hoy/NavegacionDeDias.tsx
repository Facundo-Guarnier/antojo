import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useRef, useState } from 'react'
import { Campo } from '@/components/campo'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { sumarDias } from '@/lib/dia'
import { leerDia, PRIMER_DIA } from '@/paginas/hoy/diaDeLaVista'

interface Props {
  dia: string
  hoy: string
  onDia: (dia: string) => void
}

/** Un día para atrás, uno para adelante o una fecha. No pasa de hoy. */
export function NavegacionDeDias({ dia, hoy, onDia }: Props) {
  // Al escribir el año pasa por 0002 o 0202: hasta que sea un día que sirva, queda solo en el campo.
  const [escrito, setEscrito] = useState<string | null>(null)

  const anterior = useRef<HTMLButtonElement>(null)

  return (
    <nav aria-label="Día" className="mb-4 flex flex-wrap items-center gap-1">
      <IconButton
        ref={anterior}
        aria-label="Día anterior"
        disabled={dia <= PRIMER_DIA}
        onClick={() => onDia(sumarDias(dia, -1))}
      >
        <ChevronLeft aria-hidden="true" />
      </IconButton>
      <Campo
        etiqueta={<span className="sr-only">Ir a una fecha</span>}
        containerClassName="w-44 gap-0"
        type="date"
        min={PRIMER_DIA}
        max={hoy}
        value={escrito ?? dia}
        onChange={(e) => {
          const elegido = leerDia(e.target.value, hoy)
          setEscrito(elegido ? null : e.target.value)
          if (elegido) onDia(elegido)
        }}
        onBlur={() => setEscrito(null)}
      />
      <IconButton
        aria-label="Día siguiente"
        // Con `disabled`, al llegar a hoy el botón perdería el foco.
        aria-disabled={dia >= hoy}
        className="aria-disabled:opacity-(--md-disabled-content)"
        onClick={() => {
          if (dia < hoy) onDia(sumarDias(dia, 1))
        }}
      >
        <ChevronRight aria-hidden="true" />
      </IconButton>
      {dia === hoy ? null : (
        <Button
          variant="text"
          onClick={() => {
            // Este botón se va: el foco pasa a uno que queda.
            anterior.current?.focus()
            onDia(hoy)
          }}
        >
          Ir a hoy
        </Button>
      )}
    </nav>
  )
}
