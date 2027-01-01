import { Bookmark, ChevronRight, Plus } from 'lucide-react'
import { useId, useRef } from 'react'
import { Link } from 'react-router-dom'
import {
  DIAS_PARA_PREGUNTAR,
  faltaPreguntar,
  marcaDelEvento,
} from '@/components/eventos/describirEvento'
import { Plegable } from '@/components/eventos/Plegable'
import { SugerenciasDelDia } from '@/components/eventos/SugerenciasDelDia'
import { TACTIL } from '@/components/eventos/tactil'
import { Button } from '@/components/ui/button'
import { cardVariants } from '@/components/ui/card'
import { ListItem } from '@/components/ui/list-item'
import { Skeleton } from '@/components/ui/skeleton'
import { useEventos, yaPaso, type Evento } from '@/datos/eventos'
import { sumarDias, zonaDelDispositivo } from '@/lib/dia'
import { sugerenciasDelDia } from '@/lib/sugerencias'
import { cn } from '@/lib/utils'
import { AvisoConReintento } from '@/paginas/hoy/AvisoConReintento'
import { nombreDelDia } from '@/paginas/hoy/diaDeLaVista'
import { useAhora } from '@/paginas/hoy/useAhora'
import { useFalloConReintento } from '@/paginas/hoy/useFalloConReintento'

interface Props {
  dia: string
  hoy: string
}

/**
 * Los eventos en la pantalla de un día. Se ve de pasada: ni tipo, ni nombre, ni criterios, ni qué se contestó. Mirando hoy
 * suma los de la última semana a los que les falta el «¿cómo salió?» y, plegadas, las ideas.
 */
export function EventosDelDia({ dia, hoy }: Props) {
  const id = useId()
  const titulo = useRef<HTMLHeadingElement>(null)
  const ahora = useAhora()
  const esHoy = dia === hoy
  const consulta = useEventos(
    esHoy ? sumarDias(hoy, -DIAS_PARA_PREGUNTAR) : dia,
    esHoy ? sumarDias(hoy, 1) : dia
  )
  const { fallo, reintentando } = useFalloConReintento(consulta)

  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <h2
          id={id}
          ref={titulo}
          tabIndex={-1}
          className="px-1 text-m3-title-md focus-visible:outline-hidden"
        >
          Eventos
        </h2>
        <Button asChild variant="text" className={TACTIL}>
          <Link to={`/eventos/nuevo?dia=${dia}`}>
            <Plus aria-hidden="true" />
            Agregar evento
          </Link>
        </Button>
      </div>
      {consulta.data !== undefined ? (
        <Contenido eventos={consulta.data} dia={dia} hoy={hoy} ahora={ahora} />
      ) : fallo ? (
        <div className="px-1">
          <AvisoConReintento
            texto="No pudimos traer tus eventos."
            reintentando={reintentando}
            onReintentar={() => void consulta.refetch()}
            destino={() => titulo.current}
          />
        </div>
      ) : (
        <div aria-busy="true">
          <p role="status" className="sr-only">
            Cargando…
          </p>
          <Skeleton aria-hidden="true" className="h-5 w-48 max-w-full" />
        </div>
      )}
    </section>
  )
}

function Contenido({
  eventos,
  dia,
  hoy,
  ahora,
}: Props & { eventos: readonly Evento[]; ahora: Date }) {
  const momento = { hoy, ahora, zona: zonaDelDispositivo() }
  const esHoy = dia === hoy
  const delDia = eventos.filter((e) => e.dia === dia)
  // Los más nuevos primero: son los que mejor se recuerdan.
  const deAntes = esHoy
    ? eventos.filter((e) => e.dia < hoy && faltaPreguntar(e, momento)).reverse()
    : []
  const ideas = esHoy
    ? sugerenciasDelDia(
        hoy,
        eventos.filter((e) => !yaPaso(e, momento))
      )
    : []

  if (delDia.length + deAntes.length + ideas.length === 0) {
    return (
      <p className="px-1 text-m3-body-sm text-on-surface-variant">
        {esHoy ? 'No hay ninguno para hoy.' : 'No hay ninguno ese día.'}
      </p>
    )
  }
  return (
    <>
      {delDia.length + deAntes.length > 0 ? (
        <ul
          className={cn(
            cardVariants({ variant: 'tonal' }),
            'divide-y divide-outline-variant overflow-hidden'
          )}
        >
          {[...delDia, ...deAntes].map((evento) => {
            const nombre = marcaDelEvento(evento, eventos)
            const pregunta = faltaPreguntar(evento, momento)
            return (
              <li key={evento.id}>
                <ListItem
                  asChild
                  className="focus-visible:ring-inset"
                  leading={<Bookmark aria-hidden="true" className="size-5" />}
                  headline={pregunta ? '¿Cómo salió?' : nombre}
                  supporting={
                    pregunta ? (
                      <span className="block wrap-break-word whitespace-normal">
                        {`${nombre} · ${nombreDelDia(evento.dia, hoy)}`}
                      </span>
                    ) : undefined
                  }
                  trailing={<ChevronRight aria-hidden="true" className="size-5" />}
                >
                  <Link to={`/eventos/${evento.id}`} />
                </ListItem>
              </li>
            )
          })}
        </ul>
      ) : null}
      {ideas.length > 0 ? (
        // Plegadas: el texto deja ver de qué evento se trata.
        <Plegable key={dia} titulo="Ideas para hoy">
          <SugerenciasDelDia sugerencias={ideas} />
        </Plegable>
      ) : null}
    </>
  )
}
