import { CalendarX } from 'lucide-react'
import { Link } from 'react-router-dom'
import { EstadoVacio } from '@/components/estado-vacio'
import { Button } from '@/components/ui/button'

export function EventoQueNoEsta() {
  return (
    <EstadoVacio
      icono={CalendarX}
      titulo="Este evento no está"
      ayuda="Puede haberse borrado, quizás desde otro dispositivo."
      accion={
        <Button asChild variant="tonal">
          <Link to="/">Ir a hoy</Link>
        </Button>
      }
    />
  )
}
