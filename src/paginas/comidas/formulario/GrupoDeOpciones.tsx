import { useId } from 'react'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'

interface Props<T extends string> {
  etiqueta: string
  valor: T
  opciones: readonly { valor: T; etiqueta: string }[]
  onValor: (valor: T) => void
  disabled?: boolean
}

/** Una pregunta con sus opciones a la vista, para un formulario. */
export function GrupoDeOpciones<T extends string>({
  etiqueta,
  valor,
  opciones,
  onValor,
  disabled,
}: Props<T>) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1">
      <span id={id} className="text-m3-body-sm text-on-surface-variant">
        {etiqueta}
      </span>
      <RadioGroup
        aria-labelledby={id}
        value={valor}
        onValueChange={(v) => onValor(v as T)}
        disabled={disabled}
        className="flex flex-wrap gap-x-6 gap-y-0"
      >
        {opciones.map((o) => (
          <div key={o.valor} className="flex min-h-10 items-center gap-3">
            <RadioGroupItem id={`${id}-${o.valor}`} value={o.valor} />
            <Label
              htmlFor={`${id}-${o.valor}`}
              className="py-2 text-m3-body-lg leading-normal text-on-surface"
            >
              {o.etiqueta}
            </Label>
          </div>
        ))}
      </RadioGroup>
    </div>
  )
}
