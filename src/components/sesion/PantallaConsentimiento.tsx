import { useState, type ReactNode } from 'react'
import { EntradaAntojo } from '@/components/sesion/EntradaAntojo'
import { PuntosDePrivacidad } from '@/components/sesion/PantallaConsentimientoPuntos'
import { useSalir } from '@/components/sesion/useSalir'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/circular-progress'
import { ErrorDeDatos } from '@/datos/cliente'

const FALLOS = {
  'texto-viejo':
    'Este texto cambió y el que estás viendo es el anterior, así que no se guardó nada. Recargá la página para leer el actual.',
  otro: 'No se pudo guardar. Revisá tu conexión y probá de nuevo.',
}

interface Props {
  /** Guarda el consentimiento. Si tira, la pantalla avisa y se puede reintentar. */
  onAceptar: () => Promise<void>
  /** Para llevarse o borrar lo ya cargado sin dar el consentimiento. */
  misDatos?: ReactNode
}

/** Lo que se acepta antes de cargar el primer dato. El texto es el de `docs/dominio.md`, «Privacidad». */
export function PantallaConsentimiento({ onAceptar, misDatos }: Props) {
  const { salir, saliendo, error: errorAlSalir } = useSalir()
  const [guardando, setGuardando] = useState(false)
  const [fallo, setFallo] = useState<'texto-viejo' | 'otro' | null>(null)

  const aceptar = async () => {
    setGuardando(true)
    setFallo(null)
    try {
      await onAceptar()
    } catch (error) {
      const viejo = error instanceof ErrorDeDatos && error.motivo === 'version_desactualizada'
      setFallo(viejo ? 'texto-viejo' : 'otro')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <EntradaAntojo
      titulo="Antes de empezar"
      descripcion="Antojo guarda lo que comés, cómo dormís y cómo te sentís, incluidos el deseo y la vida sexual si elegís anotarlos. Son datos íntimos: esto es lo que pasa con ellos."
      error={fallo ? FALLOS[fallo] : errorAlSalir}
      enlaces={misDatos}
      acciones={
        <>
          {fallo === 'texto-viejo' ? (
            // Reintentar daría lo mismo: hay que leer el texto que vale hoy.
            <Button onClick={() => window.location.reload()} disabled={saliendo}>
              Recargar y leer el actual
            </Button>
          ) : (
            <Button onClick={() => void aceptar()} disabled={guardando || saliendo}>
              {guardando ? <Spinner /> : null}
              {guardando ? 'Guardando…' : 'Dar mi consentimiento y empezar'}
            </Button>
          )}
          <Button variant="text" onClick={salir} disabled={guardando || saliendo}>
            {saliendo ? 'Saliendo…' : 'Ahora no, salir'}
          </Button>
        </>
      }
    >
      <PuntosDePrivacidad />
    </EntradaAntojo>
  )
}
