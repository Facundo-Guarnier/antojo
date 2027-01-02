import { useId } from 'react'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'

interface Props {
  texto: string
  error?: string
  onTexto: (texto: string) => void
  onBlur: () => void
}

/** Cómo se hace: un texto largo, opcional. */
export function Preparacion({ texto, error, onTexto, onBlur }: Props) {
  const id = useId()
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>Preparación (opcional)</Label>
      <Textarea
        id={id}
        className="field-sizing-content min-h-40"
        value={texto}
        aria-invalid={error !== undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(e) => onTexto(e.target.value)}
        onBlur={onBlur}
      />
      {error ? (
        <p id={`${id}-error`} className="text-m3-body-sm text-error">
          {error}
        </p>
      ) : null}
    </div>
  )
}
