import { ChartNoAxesColumn, Download, Eye, Stethoscope, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { EntradaAntojo } from '@/components/sesion/EntradaAntojo'
import { useSalir } from '@/components/sesion/useSalir'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/circular-progress'

const PUNTOS: { icono: LucideIcon; titulo: string; texto: string }[] = [
  {
    icono: Eye,
    titulo: 'Quien administra la base puede leer todo',
    texto:
      'Tus datos no están cifrados frente a esa persona. El resto de quienes usan Antojo no los ve.',
  },
  {
    icono: Download,
    titulo: 'Los podés exportar y borrar',
    texto: 'Cuando quieras. Lo que borrás se elimina de verdad, no queda oculto.',
  },
  {
    icono: ChartNoAxesColumn,
    titulo: 'Sin analítica de terceros',
    texto: 'Ningún servicio externo mide cómo usás la app.',
  },
  {
    icono: Stethoscope,
    titulo: 'No es consejo médico',
    texto:
      'Antojo muestra coincidencias, no causas. Ante una duda de salud, consultá a un profesional.',
  },
]

interface Props {
  /** Guarda el consentimiento. Si tira, la pantalla avisa y se puede reintentar. */
  onAceptar: () => Promise<void>
}

/** Lo que se acepta antes de cargar el primer dato. El texto es el de `docs/dominio.md`, «Privacidad». */
export function PantallaConsentimiento({ onAceptar }: Props) {
  const { salir, saliendo, error: errorAlSalir } = useSalir()
  const [guardando, setGuardando] = useState(false)
  const [fallo, setFallo] = useState(false)

  const aceptar = async () => {
    setGuardando(true)
    setFallo(false)
    try {
      await onAceptar()
    } catch {
      setFallo(true)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <EntradaAntojo
      titulo="Antes de empezar"
      descripcion="Antojo guarda lo que comés, cómo dormís y cómo te sentís, incluidos el deseo y la vida sexual si elegís anotarlos. Son datos íntimos: esto es lo que pasa con ellos."
      error={fallo ? 'No se pudo guardar. Revisá tu conexión y probá de nuevo.' : errorAlSalir}
      acciones={
        <>
          <Button onClick={() => void aceptar()} disabled={guardando || saliendo}>
            {guardando ? <Spinner /> : null}
            {guardando ? 'Guardando…' : 'Dar mi consentimiento y empezar'}
          </Button>
          <Button variant="text" onClick={salir} disabled={guardando || saliendo}>
            {saliendo ? 'Saliendo…' : 'Ahora no, salir'}
          </Button>
        </>
      }
    >
      <ul className="flex flex-col gap-4">
        {PUNTOS.map(({ icono: Icono, titulo, texto }) => (
          <li key={titulo} className="flex gap-3">
            <Icono aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
            <div>
              <p className="text-m3-title-sm text-on-surface">{titulo}</p>
              <p className="text-m3-body-md text-on-surface-variant">{texto}</p>
            </div>
          </li>
        ))}
      </ul>
    </EntradaAntojo>
  )
}
