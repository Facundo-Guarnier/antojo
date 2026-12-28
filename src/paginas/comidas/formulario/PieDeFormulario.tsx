import type { MouseEvent } from 'react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/circular-progress'

interface Props {
  accion: string
  guardando: boolean
  /** Por qué no se pudo guardar. */
  fallo: string | null
  onCancelar: () => void
  /** Botones de 48 px. */
  grande?: boolean
}

/** Si no, al apretar el campo mostraría su error, los botones se correrían y el clic se perdería. */
const sinMoverElFoco = (e: MouseEvent) => e.preventDefault()

/** El final de todo formulario: el aviso si falló, «Cancelar» y el botón que guarda. */
export function PieDeFormulario({ accion, guardando, fallo, onCancelar, grande }: Props) {
  const size = grande ? 'lg' : undefined
  return (
    <div className="flex flex-col gap-4">
      {fallo ? (
        <Alert variant="destructive">
          <AlertDescription>{fallo}</AlertDescription>
        </Alert>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          variant="text"
          size={size}
          onMouseDown={sinMoverElFoco}
          onClick={onCancelar}
          disabled={guardando}
        >
          Cancelar
        </Button>
        <Button type="submit" size={size} onMouseDown={sinMoverElFoco} disabled={guardando}>
          {guardando ? <Spinner /> : null}
          {guardando ? 'Guardando…' : accion}
        </Button>
      </div>
    </div>
  )
}
