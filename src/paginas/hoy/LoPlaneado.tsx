import { useRef } from 'react'
import { EsqueletoLista } from '@/components/esqueleto-lista'
import { Button } from '@/components/ui/button'
import { cardVariants } from '@/components/ui/card'
import { estadoDe, type Planeada } from '@/datos/plan'
import { cn } from '@/lib/utils'
import { ETIQUETA_DEL_MOMENTO } from '@/paginas/comidas/momentos'
import { AvisoConReintento } from '@/paginas/hoy/AvisoConReintento'
import { nombreDelDia } from '@/paginas/hoy/diaDeLaVista'
import type { EstadoDeConsulta } from '@/paginas/hoy/falloDeConsulta'
import { PlaneadaDelDia, type AccionesDePlaneada } from '@/paginas/hoy/PlaneadaDelDia'
import { faltaResolver } from '@/paginas/hoy/planeadas'
import { useFalloConReintento } from '@/paginas/hoy/useFalloConReintento'
import { useRescateDelFoco } from '@/paginas/hoy/useRescateDelFoco'
import { ID_DE_LA_ZONA } from '@/paginas/hoy/volverElFoco'

interface Props extends AccionesDePlaneada {
  plan: EstadoDeConsulta<Planeada[]>
  hoy: string
  ocultarNumeros: boolean
  /** Los `id` de las que se están resolviendo. */
  ocupadas: ReadonlySet<string>
  onNoSaltee: (planeada: Planeada) => void
}

/** Lo planeado del día que falta resolver. Sin nada planeado no ocupa lugar. Lo ya comido va en la lista de siempre. */
export function LoPlaneado({
  plan,
  hoy,
  ocultarNumeros,
  ocupadas,
  onNoSaltee,
  ...acciones
}: Props) {
  const titulo = useRef<HTMLHeadingElement>(null)
  const destino = () => titulo.current ?? document.getElementById(ID_DE_LA_ZONA)
  const alEnfocar = useRescateDelFoco(plan.data, destino)
  const { fallo, reintentando } = useFalloConReintento(plan)

  if (plan.data === undefined) {
    if (fallo) {
      return (
        <AvisoConReintento
          texto="No pudimos traer lo planeado."
          reintentando={reintentando}
          onReintentar={() => void plan.refetch()}
          destino={destino}
        />
      )
    }
    return (
      <div aria-busy="true">
        <p role="status" className="sr-only">
          Cargando lo planeado…
        </p>
        <EsqueletoLista filas={1} />
      </div>
    )
  }

  const pendientes = plan.data.filter((p) => faltaResolver(p, hoy))
  const salteadas = plan.data.filter((p) => estadoDe(p, hoy) === 'salteada')
  // Registradas con fecha de otro día: no están en la lista de este.
  const deOtroDia = plan.data.filter((p) => p.registro && p.registro.dia !== p.dia)
  if (pendientes.length + salteadas.length + deOtroDia.length === 0) return null

  return (
    <section aria-labelledby="lo-planeado" className="min-w-0" onFocus={alEnfocar}>
      <h2
        id="lo-planeado"
        ref={titulo}
        tabIndex={-1}
        className="mb-2 px-1 text-m3-title-md focus-visible:outline-hidden"
      >
        Lo planeado
      </h2>
      {pendientes.length > 0 ? (
        <ul
          className={cn(
            cardVariants({ variant: 'tonal' }),
            'divide-y divide-outline-variant overflow-hidden'
          )}
        >
          {pendientes.map((p) => (
            <PlaneadaDelDia
              key={p.id}
              planeada={p}
              hoy={hoy}
              ocultarNumeros={ocultarNumeros}
              ocupada={ocupadas.has(p.id)}
              {...acciones}
            />
          ))}
        </ul>
      ) : null}
      {salteadas.length + deOtroDia.length > 0 ? (
        <ul className="mt-1 px-1 text-m3-body-md text-on-surface-variant">
          {salteadas.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-2">
              <span className="min-w-0 wrap-break-word">
                {p.nombre} · {ETIQUETA_DEL_MOMENTO[p.momento]}, salteada
              </span>
              <Button
                variant="text"
                size="lg"
                className="px-4"
                aria-label={`No lo salteé: ${p.nombre}`}
                aria-disabled={ocupadas.has(p.id)}
                onClick={() => onNoSaltee(p)}
              >
                No lo salteé
              </Button>
            </li>
          ))}
          {deOtroDia.map((p) => (
            <li key={p.id} className="py-2 wrap-break-word">
              {p.nombre} · {ETIQUETA_DEL_MOMENTO[p.momento]}, con registro en otro día:{' '}
              {nombreDelDia(p.registro!.dia, hoy)}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}
