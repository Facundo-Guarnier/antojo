import { Check } from 'lucide-react'
import { useId } from 'react'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import type { ValorDeSensacion } from '@/datos/sensaciones'
import { EstadoDeGuardado } from '@/paginas/hoy/EstadoDeGuardado'
import { useElegido } from '@/paginas/hoy/useGuardadoSolo'

const VALORES = [1, 2, 3, 4, 5] as const

interface Props {
  titulo: string
  /** Qué quieren decir el 1 y el 5. */
  extremos: [uno: string, cinco: string]
  guardado: ValorDeSensacion | null
  /** `null` la borra. */
  guardar: (valor: ValorDeSensacion | null) => Promise<void>
  /** Para el aviso si falla: «No se pudo guardar tu energía». */
  que: string
}

/** Del 1 al 5, con un toque. Tocar el elegido lo borra. */
export function EscalaDeCinco({ titulo, extremos, guardado, guardar, que }: Props) {
  const id = useId()
  const { valor, elegir, estado } = useElegido(guardado, guardar, que)
  const nombres: Partial<Record<ValorDeSensacion, string>> = { 1: extremos[0], 5: extremos[1] }

  return (
    <div className="flex flex-col gap-1.5">
      <p className="flex items-center gap-2 text-m3-label-lg">
        <span id={id}>{titulo}</span>
        <EstadoDeGuardado estado={estado} />
      </p>
      <ToggleGroup
        type="single"
        variant="segmented"
        size="lg"
        className="w-full"
        aria-labelledby={id}
        value={valor === null ? '' : String(valor)}
        onValueChange={(nuevo) => elegir(VALORES.find((v) => String(v) === nuevo) ?? null)}
      >
        {VALORES.map((v) => (
          <ToggleGroupItem
            key={v}
            value={String(v)}
            className="min-w-0 flex-1 gap-1 px-0"
            aria-label={nombres[v] ? `${v}, ${nombres[v].toLowerCase()}` : String(v)}
          >
            {v === valor ? <Check aria-hidden="true" /> : null}
            {v}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <p
        aria-hidden="true"
        className="flex justify-between gap-4 px-1 text-m3-body-sm text-on-surface-variant"
      >
        <span>{extremos[0]}</span>
        <span className="text-right">{extremos[1]}</span>
      </p>
    </div>
  )
}
