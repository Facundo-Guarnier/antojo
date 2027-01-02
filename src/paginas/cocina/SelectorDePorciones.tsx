import { Minus, Plus } from 'lucide-react'
import { useId } from 'react'
import { escribirCantidad, leerCantidad, siguientePaso } from '@/components/alimentos/cantidades'
import { Campo } from '@/components/campo'
import { IconButton } from '@/components/ui/icon-button'

const PASO = 0.5

interface Props {
  etiqueta: string
  /** Como se escribió: mientras se edita puede no ser un número. */
  texto: string
  onTexto: (texto: string) => void
  error?: string
  apoyo?: string
}

/** Cuántas porciones: de a media con los botones, o a mano. */
export function SelectorDePorciones({ etiqueta, texto, onTexto, error, apoyo }: Props) {
  const id = useId()
  const pie = error ?? apoyo
  const actual = leerCantidad(texto) ?? 0
  const menos = siguientePaso(actual, PASO, -1)
  const mas = siguientePaso(actual, PASO, 1)
  const ir = (a: number | null) => {
    if (a !== null) onTexto(escribirCantidad(a))
  }
  return (
    <div className="grid gap-1.5">
      <p aria-hidden="true" className="text-m3-label-lg">
        {etiqueta}
      </p>
      <div className="flex items-center gap-2">
        <IconButton
          variant="tonal"
          className="size-12 aria-disabled:opacity-(--md-disabled-content)"
          aria-label={`Menos: ${etiqueta}`}
          // Sin `disabled`: al llegar al tope el botón conserva el foco.
          aria-disabled={menos === null}
          onClick={() => ir(menos)}
        >
          <Minus aria-hidden="true" />
        </IconButton>
        <Campo
          etiqueta={<span className="sr-only">{etiqueta}</span>}
          containerClassName="w-24 shrink-0 gap-0"
          className="h-12 px-1 text-center"
          inputMode="decimal"
          autoComplete="off"
          value={texto}
          aria-invalid={error ? true : undefined}
          aria-describedby={pie ? `${id}-pie` : undefined}
          onChange={(e) => onTexto(e.target.value)}
          onFocus={(e) => e.target.select()}
        />
        <IconButton
          variant="tonal"
          className="size-12"
          aria-label={`Más: ${etiqueta}`}
          onClick={() => ir(mas)}
        >
          <Plus aria-hidden="true" />
        </IconButton>
      </div>
      {pie ? (
        <p
          id={`${id}-pie`}
          aria-live="polite"
          className={
            error ? 'text-m3-body-sm text-error' : 'text-m3-body-sm text-on-surface-variant'
          }
        >
          {pie}
        </p>
      ) : null}
    </div>
  )
}
