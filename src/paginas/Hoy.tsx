import { CalendarDays } from 'lucide-react'
import { EstadoVacio } from '@/components/estado-vacio'
import { PaginaAntojo } from '@/components/shell/PaginaAntojo'

export default function Hoy() {
  return (
    <PaginaAntojo title="Hoy">
      <EstadoVacio icono={CalendarDays} titulo="Todavía no se puede registrar el día" />
    </PaginaAntojo>
  )
}
