import { useId } from 'react'
import { ETIQUETA_DEL_TIPO } from '@/components/eventos/describirEvento'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { TIPOS_DE_EVENTO, type TipoDeEvento } from '@/datos/eventos'

interface Props {
  valor: TipoDeEvento | null
  error?: string
  onValor: (tipo: TipoDeEvento) => void
}

export function CampoDeTipo({ valor, error, onValor }: Props) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1">
      <span id={id} className="text-m3-label-lg">
        ¿Qué es?
      </span>
      <RadioGroup
        aria-labelledby={id}
        aria-invalid={error !== undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        value={valor ?? ''}
        onValueChange={(v) => {
          const tipo = TIPOS_DE_EVENTO.find((t) => t === v)
          if (tipo) onValor(tipo)
        }}
        className="grid-cols-1 gap-x-4 gap-y-0 min-[360px]:grid-cols-2 min-[600px]:grid-cols-3"
      >
        {TIPOS_DE_EVENTO.map((tipo) => (
          <div key={tipo} className="flex min-h-12 min-w-0 items-center gap-3">
            <RadioGroupItem id={`${id}-${tipo}`} value={tipo} />
            <Label
              htmlFor={`${id}-${tipo}`}
              className="min-w-0 flex-1 py-3 text-m3-body-lg leading-normal text-on-surface"
            >
              {ETIQUETA_DEL_TIPO[tipo]}
            </Label>
          </div>
        ))}
      </RadioGroup>
      {error ? (
        <p id={`${id}-error`} className="text-m3-body-sm text-error">
          {error}
        </p>
      ) : null}
    </div>
  )
}
