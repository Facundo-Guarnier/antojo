import { Utensils } from 'lucide-react'
import { Link } from 'react-router-dom'
import { EstadoVacio } from '@/components/estado-vacio'
import { Button } from '@/components/ui/button'

export function AlimentoQueNoEsta() {
  return (
    <EstadoVacio
      icono={Utensils}
      titulo="Este alimento no está"
      ayuda="Puede estar archivado o haberse borrado."
      accion={
        <Button asChild variant="tonal">
          <Link to="/comidas?pestana=alimentos">Ver los alimentos</Link>
        </Button>
      }
    />
  )
}
