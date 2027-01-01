import { Check } from 'lucide-react'
import { useId, useState } from 'react'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { lunesDe } from '@/lib/semana'
import { NavegacionDeSemanas } from '@/paginas/semana/NavegacionDeSemanas'
import { diasParaMostrar } from '@/paginas/semana/semanaDeLaVista'

interface Props {
  etiqueta: string
  /** La semana con la que abre es la de este día. */
  desde: string
  hoy: string
  elegidos: readonly string[]
  onElegidos: (dias: string[]) => void
  /** Se puede elegir más de uno, también de semanas distintas. */
  varios?: boolean
  /** Uno que no se ofrece. */
  menos?: string
}

/** Elegir días de a una semana. Lo elegido en otra semana se conserva al cambiar. */
export function SelectorDeDias({
  etiqueta,
  desde,
  hoy,
  elegidos,
  onElegidos,
  varios = false,
  menos,
}: Props) {
  const id = useId()
  const [lunes, setLunes] = useState(() => lunesDe(desde))
  const dias = diasParaMostrar(lunes)

  const opciones = dias.map(({ dia, nombre, mes }) => (
    <ToggleGroupItem
      key={dia}
      value={dia}
      disabled={dia === menos}
      className="h-auto min-h-12 min-w-0 gap-1 px-2 whitespace-normal"
    >
      {elegidos.includes(dia) ? <Check aria-hidden="true" /> : null}
      <span>
        {nombre}
        <span className="sr-only"> de {mes}</span>
        {dia === hoy ? ' (hoy)' : null}
      </span>
    </ToggleGroupItem>
  ))
  const comun = {
    variant: 'outline' as const,
    'aria-labelledby': id,
    className: 'grid grid-cols-2 gap-2 min-[600px]:grid-cols-4',
  }

  return (
    <div className="grid gap-1.5">
      <p id={id} className="text-m3-label-lg">
        {etiqueta}
      </p>
      <NavegacionDeSemanas lunes={lunes} hoy={hoy} onLunes={setLunes} />
      {varios ? (
        <ToggleGroup
          {...comun}
          type="multiple"
          value={[...elegidos]}
          onValueChange={(nuevos) => onElegidos(nuevos)}
        >
          {opciones}
        </ToggleGroup>
      ) : (
        <ToggleGroup
          {...comun}
          type="single"
          value={elegidos[0] ?? ''}
          // Tocar el elegido no lo saca: siempre hay un día.
          onValueChange={(nuevo) => {
            if (nuevo) onElegidos([nuevo])
          }}
        >
          {opciones}
        </ToggleGroup>
      )}
    </div>
  )
}
