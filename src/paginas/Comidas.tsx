import { Utensils } from 'lucide-react'
import { EstadoVacio } from '@/components/estado-vacio'
import { PaginaAntojo } from '@/components/shell/PaginaAntojo'

export default function Comidas() {
  return (
    <PaginaAntojo title="Comidas">
      <EstadoVacio icono={Utensils} titulo="Todavía no se pueden cargar comidas" />
    </PaginaAntojo>
  )
}
