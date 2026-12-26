import { Link } from 'react-router-dom'
import { EstadoVacio } from '@/components/estado-vacio'
import { PaginaAntojo } from '@/components/shell/PaginaAntojo'
import { Button } from '@/components/ui/button'

export default function NoExiste() {
  return (
    <PaginaAntojo title="Página no encontrada" tituloDeLaPestana="Página no encontrada">
      <EstadoVacio
        titulo="Esta página no existe"
        ayuda="El enlace puede estar mal escrito o ser de una versión anterior."
        accion={
          <Button asChild variant="tonal">
            <Link to="/">Ir a Hoy</Link>
          </Button>
        }
      />
    </PaginaAntojo>
  )
}
