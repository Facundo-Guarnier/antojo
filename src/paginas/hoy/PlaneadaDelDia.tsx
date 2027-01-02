import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/circular-progress'
import { estadoDe, type Planeada } from '@/datos/plan'
import { ETIQUETA_DEL_MOMENTO } from '@/paginas/comidas/momentos'
import {
  describirPlaneada,
  detallesDeCocina,
  kcalDeLaPlaneada,
  recetaPorCocinar,
  tienePorciones,
} from '@/paginas/hoy/planeadas'

export interface AccionesDePlaneada {
  onComi: (planeada: Planeada) => void
  /** `origen` es el botón al que vuelve el foco al cerrar la hoja. */
  onOtraCantidad: (planeada: Planeada, origen: HTMLElement) => void
  onOtraCosa: (planeada: Planeada, origen: HTMLElement) => void
  onSaltee: (planeada: Planeada) => void
  onCocinar: (planeada: Planeada, origen: HTMLElement) => void
}

interface Props extends AccionesDePlaneada {
  planeada: Planeada
  hoy: string
  ocultarNumeros: boolean
  ocupada: boolean
}

/** Una comida planeada sin resolver, con sus respuestas. Es un `<li>`. */
export function PlaneadaDelDia({
  planeada,
  hoy,
  ocultarNumeros,
  ocupada,
  onComi,
  onOtraCantidad,
  onOtraCosa,
  onSaltee,
  onCocinar,
}: Props) {
  const { nombre, momento } = planeada
  const pie = [
    ETIQUETA_DEL_MOMENTO[momento],
    estadoDe(planeada, hoy) === 'sin-registrar' ? 'sin registrar' : null,
    ...detallesDeCocina(planeada),
    ocultarNumeros ? null : kcalDeLaPlaneada(planeada),
  ].filter(Boolean)
  // Ocupados y no deshabilitados: así no pierden el foco.
  const alTocar = { size: 'lg', 'aria-disabled': ocupada } as const

  return (
    <li className="flex flex-col gap-2 px-4 pt-3 pb-2">
      <div className="min-w-0 text-on-surface-variant">
        <h3 className="text-m3-body-lg wrap-break-word text-on-surface">{nombre}</h3>
        <p className="line-clamp-2 text-m3-body-md">{describirPlaneada(planeada)}</p>
        <p className="text-m3-body-sm">{pie.join(' · ')}</p>
      </div>
      <div className="flex flex-wrap items-center gap-x-1 gap-y-2">
        <Button
          {...alTocar}
          variant="tonal"
          className="px-5"
          aria-label={`Comí esto: ${nombre}`}
          aria-busy={ocupada}
          onClick={() => onComi(planeada)}
        >
          {ocupada ? <Spinner /> : null}
          Comí esto
        </Button>
        {tienePorciones(planeada) ? (
          <Button
            {...alTocar}
            variant="text"
            className="px-3"
            aria-label={`Comí otra cantidad: ${nombre}`}
            onClick={(e) => {
              if (!ocupada) onOtraCantidad(planeada, e.currentTarget)
            }}
          >
            Comí otra cantidad
          </Button>
        ) : null}
        <Button
          {...alTocar}
          variant="text"
          className="px-3"
          aria-label={`Comí otra cosa: ${nombre}`}
          onClick={(e) => {
            if (!ocupada) onOtraCosa(planeada, e.currentTarget)
          }}
        >
          Comí otra cosa
        </Button>
        <Button
          {...alTocar}
          variant="text"
          className="px-3"
          aria-label={`Lo salteé: ${nombre}`}
          onClick={() => onSaltee(planeada)}
        >
          Lo salteé
        </Button>
        {recetaPorCocinar(planeada) ? (
          <Button
            {...alTocar}
            variant="text"
            className="px-3"
            aria-label={`Cociné esto: ${nombre}`}
            onClick={(e) => {
              if (!ocupada) onCocinar(planeada, e.currentTarget)
            }}
          >
            Cociné esto
          </Button>
        ) : null}
      </div>
    </li>
  )
}
