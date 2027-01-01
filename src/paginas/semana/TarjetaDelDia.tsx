import { Bookmark, Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { marcaDelEvento } from '@/components/eventos/describirEvento'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cardVariants } from '@/components/ui/card'
import type { Evento } from '@/datos/eventos'
import type { Objetivo } from '@/datos/objetivos'
import type { Planeada } from '@/datos/plan'
import { MOMENTOS } from '@/datos/registros'
import { cn } from '@/lib/utils'
import { ETIQUETA_DEL_MOMENTO } from '@/paginas/comidas/momentos'
import { conMayuscula } from '@/paginas/hoy/diaDeLaVista'
import { PlaneadaDelDia, type AccionesDePlaneada } from '@/paginas/semana/PlaneadaDelDia'
import { ResumenDelPlan } from '@/paginas/semana/ResumenDelPlan'
import { diaCorto, idDelDia, mesDe } from '@/paginas/semana/semanaDeLaVista'

const ENLACE =
  'state-layer inline-flex min-h-12 items-center gap-2 rounded-md px-2 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-hidden'

interface Props extends AccionesDePlaneada {
  dia: string
  hoy: string
  planeadas: Planeada[]
  /** De cada uno acá no se usa nada más: qué es se ve recién al abrirlo. */
  eventos: Pick<Evento, 'id' | 'dia'>[]
  ocultarNumeros: boolean
  objetivo: Objetivo | null | undefined
  onAgregar: (dia: string, origen: HTMLElement) => void
}

/** Un día de la semana. Los momentos sin nada no se nombran: no es una lista de lo que falta. */
export function TarjetaDelDia({
  dia,
  hoy,
  planeadas,
  eventos,
  ocultarNumeros,
  objetivo,
  onAgregar,
  ...acciones
}: Props) {
  const id = idDelDia(dia)
  const esHoy = dia === hoy
  const nombre = (
    <span>
      {conMayuscula(diaCorto(dia))}
      <span className="sr-only"> de {mesDe(dia)}</span>
    </span>
  )
  return (
    <section
      id={id}
      aria-labelledby={`${id}-titulo`}
      aria-current={esHoy ? 'date' : undefined}
      className={cn(
        cardVariants({ variant: esHoy ? 'filled' : 'tonal' }),
        'flex min-w-0 scroll-mt-4 flex-col gap-2 p-2'
      )}
    >
      <div className="flex flex-wrap items-center gap-x-2">
        <h2 id={`${id}-titulo`} className="text-m3-title-md">
          {dia <= hoy ? (
            <Link
              to={esHoy ? '/' : `/?dia=${dia}`}
              className={cn(ENLACE, 'underline decoration-outline underline-offset-4')}
            >
              {nombre}
            </Link>
          ) : (
            <span className="inline-flex min-h-12 items-center px-2">{nombre}</span>
          )}
        </h2>
        {esHoy ? <Badge>Hoy</Badge> : null}
      </div>
      {eventos.length > 0 ? (
        <ul className="flex flex-wrap gap-1">
          {eventos.map((evento) => (
            <li key={evento.id}>
              {/* La misma marca para todos: ni el tipo, ni el nombre, ni la hora. */}
              <Link
                to={`/eventos/${evento.id}`}
                className={cn(ENLACE, 'text-m3-label-lg text-on-surface-variant')}
              >
                <Bookmark aria-hidden="true" className="size-5" />
                {marcaDelEvento(evento, eventos)}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      {MOMENTOS.map((momento) => {
        const deEse = planeadas.filter((p) => p.momento === momento)
        if (deEse.length === 0) return null
        return (
          <section key={momento} aria-labelledby={`${id}-${momento}`}>
            <h3 id={`${id}-${momento}`} className="px-2 text-m3-label-md text-on-surface-variant">
              {ETIQUETA_DEL_MOMENTO[momento]}
            </h3>
            <ul className="[&_[data-slot=list-item]]:pl-2">
              {deEse.map((planeada) => (
                <PlaneadaDelDia key={planeada.id} planeada={planeada} hoy={hoy} {...acciones} />
              ))}
            </ul>
          </section>
        )
      })}
      {ocultarNumeros || planeadas.length === 0 ? null : (
        <div className="px-2">
          <ResumenDelPlan planeadas={planeadas} objetivo={objetivo} />
        </div>
      )}
      <Button
        variant="text"
        size="lg"
        className="mt-auto self-start px-2"
        onClick={(e) => onAgregar(dia, e.currentTarget)}
      >
        <Plus aria-hidden="true" />
        <span>
          Agregar
          <span className="sr-only">
            {' '}
            al {diaCorto(dia)} de {mesDe(dia)}
          </span>
        </span>
      </Button>
    </section>
  )
}
