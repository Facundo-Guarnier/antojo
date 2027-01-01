import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/circular-progress'

interface Props {
  error: string | null
  ocupada: boolean
  accion: { quieta: string; ocupada: string }
  onAccion: () => void
}

/** El error, si hubo, y el botón que guarda. */
export function PieDeHoja({ error, ocupada, accion, onAccion }: Props) {
  return (
    <>
      {error ? (
        <Alert>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      <Button size="lg" className="mt-auto shrink-0 self-end" disabled={ocupada} onClick={onAccion}>
        {ocupada ? <Spinner /> : null}
        {ocupada ? accion.ocupada : accion.quieta}
      </Button>
    </>
  )
}
