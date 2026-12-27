import { CookingPot } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { EstadoVacio } from '@/components/estado-vacio'
import { PaginaAntojo } from '@/components/shell/PaginaAntojo'
import { Button } from '@/components/ui/button'
import { useAlimentos } from '@/datos/alimentos'
import { useComidas } from '@/datos/comidas'
import { PARA_EDITAR, useAlDia } from '@/datos/paraEditar'
import { Carga } from '@/paginas/comidas/Carga'
import { FormularioDeComida } from '@/paginas/comidas/habituales/FormularioDeComida'

const VOLVER = { a: '/comidas', etiqueta: 'Volver a las comidas' }

/** Crear una comida habitual o editar una. */
export default function PaginaDeComida() {
  const { id } = useParams()
  const titulo = id ? 'Editar comida' : 'Comida nueva'
  return (
    <PaginaAntojo title={titulo} tituloDeLaPestana={titulo} ancho="lectura" volver={VOLVER}>
      {id ? <Editar id={id} /> : <FormularioDeComida alimentos={[]} />}
    </PaginaAntojo>
  )
}

function Editar({ id }: { id: string }) {
  const comidas = useAlDia(useComidas(PARA_EDITAR))
  const alimentos = useAlDia(useAlimentos(PARA_EDITAR))
  return (
    <Carga consulta={comidas} siFalla="No pudimos traer la comida">
      {(todas) => {
        const comida = todas.find((c) => c.id === id)
        if (!comida) return <ComidaQueNoEsta />
        // Los alimentos hacen falta antes de abrir el formulario: de ahí salen las porciones para elegir.
        return (
          <Carga consulta={alimentos} siFalla="No pudimos traer los alimentos">
            {(catalogo) => <FormularioDeComida comida={comida} alimentos={catalogo} />}
          </Carga>
        )
      }}
    </Carga>
  )
}

function ComidaQueNoEsta() {
  return (
    <EstadoVacio
      icono={CookingPot}
      titulo="Esta comida no está"
      ayuda="Puede estar archivada o haberse borrado."
      accion={
        <Button asChild variant="tonal">
          <Link to="/comidas">Ver las comidas</Link>
        </Button>
      }
    />
  )
}
