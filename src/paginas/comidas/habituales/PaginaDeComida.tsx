import { CookingPot } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { EstadoVacio } from '@/components/estado-vacio'
import { PaginaAntojo } from '@/components/shell/PaginaAntojo'
import { Button } from '@/components/ui/button'
import { useAlimentos } from '@/datos/alimentos'
import { esReceta, useComidas } from '@/datos/comidas'
import { PARA_EDITAR, useAlDia } from '@/datos/paraEditar'
import { Carga } from '@/paginas/comidas/Carga'
import { FormularioDeComida } from '@/paginas/comidas/habituales/FormularioDeComida'
import { LISTA } from '@/paginas/comidas/recetas/listas'
import { PantallaDeReceta } from '@/paginas/comidas/recetas/PantallaDeReceta'

const VOLVER = { a: LISTA.habitual, etiqueta: 'Volver a las comidas' }
const VOLVER_A_LAS_RECETAS = { a: LISTA.receta, etiqueta: 'Volver a las recetas' }

/** Crear una habitual o una receta, editarlas, o ver una receta. */
export default function PaginaDeComida() {
  const { id } = useParams()
  const [parametros] = useSearchParams()
  if (id) return <UnaComida key={id} id={id} editar={parametros.get('editar') === '1'} />
  const receta = parametros.get('tipo') === 'receta'
  const titulo = receta ? 'Receta nueva' : 'Comida nueva'
  return (
    <PaginaAntojo
      title={titulo}
      tituloDeLaPestana={titulo}
      ancho="lectura"
      volver={receta ? VOLVER_A_LAS_RECETAS : VOLVER}
    >
      <FormularioDeComida key={titulo} tipo={receta ? 'receta' : 'habitual'} alimentos={[]} />
    </PaginaAntojo>
  )
}

/** Una receta se abre para leerla; una habitual, derecho en el formulario. */
function UnaComida({ id, editar }: { id: string; editar: boolean }) {
  const consulta = useComidas()
  const comida = consulta.data?.find((c) => c.id === id)
  const receta = comida !== undefined && esReceta(comida)
  if (receta && !editar) return <PantallaDeReceta receta={comida} />
  const titulo = receta ? 'Editar receta' : comida ? 'Editar comida' : 'Comida'
  return (
    <PaginaAntojo
      title={titulo}
      tituloDeLaPestana={titulo}
      ancho="lectura"
      volver={receta ? { a: `/comidas/${id}`, etiqueta: 'Volver a la receta' } : VOLVER}
    >
      <Carga consulta={consulta} siFalla="No pudimos traer la comida">
        {() => (comida ? <Editar id={id} /> : <ComidaQueNoEsta />)}
      </Carga>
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
