import { EllipsisVertical, Lightbulb, ListChecks, Pencil, Trash2 } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { CardSeccion } from '@/components/card-seccion'
import { ComoSalio } from '@/components/eventos/ComoSalio'
import {
  cuandoEs,
  ETIQUETA_DEL_TIPO,
  MARCA_DEL_EVENTO,
  pantallaDelDia,
  tituloDelEvento,
} from '@/components/eventos/describirEvento'
import { SugerenciasDelDia } from '@/components/eventos/SugerenciasDelDia'
import { TACTIL } from '@/components/eventos/tactil'
import { PaginaAntojo } from '@/components/shell/PaginaAntojo'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { IconButton } from '@/components/ui/icon-button'
import { useEvento, yaPaso, type Evento } from '@/datos/eventos'
import { diaDeHoy, zonaDelDispositivo } from '@/lib/dia'
import { sugerenciasDelTipo } from '@/lib/sugerencias'
import { Carga } from '@/paginas/comidas/Carga'
import { ComidasDelEvento } from '@/paginas/eventos/ComidasDelEvento'
import { EventoQueNoEsta } from '@/paginas/eventos/EventoQueNoEsta'
import { noEsta } from '@/paginas/eventos/noEsta'
import { useBorrarConConfirmacion } from '@/paginas/eventos/useBorrarConConfirmacion'
import { useAhora } from '@/paginas/hoy/useAhora'

/** Un evento. Es el único lugar, con su formulario, donde se ve de qué se trata. */
export default function PaginaDeEvento() {
  const { id = '' } = useParams()
  return <Pagina key={id} id={id} />
}

function Pagina({ id }: { id: string }) {
  const navegar = useNavigate()
  const ahora = useAhora()
  const zona = zonaDelDispositivo()
  const hoy = diaDeHoy(zona, ahora)
  const consulta = useEvento(id)
  // Aunque quede el de antes en la caché: si se borró desde otro lado, ya no hay qué editar.
  const falta = noEsta(consulta.error)
  const evento = falta ? undefined : consulta.data
  const vuelta = evento ? pantallaDelDia(evento.dia, hoy) : '/'
  const { dialogo, borrar } = useBorrarConConfirmacion(
    () => void navegar(vuelta, { replace: true })
  )

  return (
    <PaginaAntojo
      title={evento ? tituloDelEvento(evento) : MARCA_DEL_EVENTO}
      // Queda en el historial: ni el tipo ni el nombre.
      tituloDeLaPestana={MARCA_DEL_EVENTO}
      subtitle={evento ? describir(evento, hoy) : undefined}
      ancho="lectura"
      volver={{ a: vuelta, etiqueta: 'Volver' }}
      actions={
        evento ? (
          <>
            <Button asChild variant="tonal" className={TACTIL}>
              <Link to={`/eventos/${id}/editar`}>
                <Pencil aria-hidden="true" />
                Editar
              </Link>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <IconButton aria-label="Más acciones" className={TACTIL}>
                  <EllipsisVertical aria-hidden="true" />
                </IconButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem className="text-error" onSelect={() => void borrar(id)}>
                  <Trash2 aria-hidden="true" />
                  Borrar
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        ) : undefined
      }
    >
      {falta ? (
        <EventoQueNoEsta />
      ) : (
        <Carga consulta={consulta} siFalla="No pudimos traer el evento">
          {(elEvento) => (
            <Detalle evento={elEvento} hoy={hoy} paso={yaPaso(elEvento, { hoy, ahora, zona })} />
          )}
        </Carga>
      )}
      {dialogo}
    </PaginaAntojo>
  )
}

/** El tipo solo si el título es el nombre. */
function describir(evento: Evento, hoy: string): string {
  const cuando = cuandoEs(evento, hoy)
  return evento.nombre && evento.tipo !== 'otro'
    ? `${ETIQUETA_DEL_TIPO[evento.tipo]} · ${cuando}`
    : cuando
}

function Detalle({ evento, hoy, paso }: { evento: Evento; hoy: string; paso: boolean }) {
  // Son para antes: los textos hablan de «hoy» y de «mañana».
  const sugerencias = paso ? [] : sugerenciasDelTipo(evento.tipo)
  return (
    <div className="flex flex-col gap-4">
      <CardSeccion
        titulo="Criterios"
        icono={<ListChecks aria-hidden="true" />}
        descripcion={
          evento.criterios.length === 0
            ? 'No anotaste ninguno. Podés sumarlos con «Editar».'
            : undefined
        }
      >
        {evento.criterios.length > 0 ? (
          <ul className="flex flex-wrap gap-2">
            {evento.criterios.map((criterio) => (
              <li
                key={criterio}
                className="max-w-full rounded-md bg-secondary-container px-3 py-2 text-m3-title-md wrap-anywhere text-on-secondary-container"
              >
                {criterio}
              </li>
            ))}
          </ul>
        ) : null}
      </CardSeccion>
      {paso ? <ComoSalio evento={evento} /> : null}
      <ComidasDelEvento evento={evento} hoy={hoy} />
      {sugerencias.length > 0 ? (
        <CardSeccion titulo="Para tener en cuenta" icono={<Lightbulb aria-hidden="true" />}>
          <SugerenciasDelDia sugerencias={sugerencias} conCuando />
        </CardSeccion>
      ) : null}
    </div>
  )
}
