import { CalendarPlus, EllipsisVertical, SlidersHorizontal, Trash2, Utensils } from 'lucide-react'
import { useRef } from 'react'
import { Button } from '@/components/ui/button'
import { cardVariants } from '@/components/ui/card'
import { Spinner } from '@/components/ui/circular-progress'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { IconButton } from '@/components/ui/icon-button'
import type { Tanda } from '@/datos/tandas'
import { cn } from '@/lib/utils'
import {
  describirTanda,
  escribirCuandoSeCocino,
  escribirPorciones,
  unaPorcion,
} from '@/paginas/cocina/porciones'

interface Acciones {
  onComerUna: (tanda: Tanda) => void
  /** `origen` es el botón al que vuelve el foco al cerrar la hoja. */
  onComer: (tanda: Tanda, origen: HTMLElement | null) => void
  onPlanear: (tanda: Tanda, origen: HTMLElement | null) => void
  onAjustar: (tanda: Tanda, origen: HTMLElement | null) => void
  onBorrar: (tanda: Tanda) => void
}

interface Props extends Acciones {
  tandas: Tanda[]
  hoy: string
  /** Los `id` de las que se están registrando. */
  ocupadas: ReadonlySet<string>
}

/** Lo cocinado que todavía tiene porciones, con lo que se puede hacer con cada cosa. */
export function EnLaHeladera({ tandas, hoy, ocupadas, ...acciones }: Props) {
  return (
    <section aria-labelledby="en-la-heladera">
      <h2 id="en-la-heladera" className="mb-2 px-1 text-m3-title-md">
        En la heladera
      </h2>
      <ul className="grid grid-cols-1 gap-3 min-[840px]:grid-cols-2 min-[1200px]:grid-cols-3">
        {tandas.map((t) => (
          <Sobra key={t.id} tanda={t} hoy={hoy} ocupada={ocupadas.has(t.id)} {...acciones} />
        ))}
      </ul>
    </section>
  )
}

function Sobra({
  tanda,
  hoy,
  ocupada,
  onComerUna,
  onComer,
  onPlanear,
  onAjustar,
  onBorrar,
}: Acciones & { tanda: Tanda; hoy: string; ocupada: boolean }) {
  const menu = useRef<HTMLButtonElement>(null)
  const { nombre, cocinada_el } = tanda
  const comerUna = `Comí ${unaPorcion(tanda) === 1 ? 'una porción' : escribirPorciones(unaPorcion(tanda))}`
  return (
    <li className={cn(cardVariants({ variant: 'tonal' }), 'flex flex-col gap-2 py-3 pr-2 pl-4')}>
      <div className="flex items-start gap-1">
        <div className="min-w-0 flex-1 pt-1">
          <h3 className="text-m3-title-md wrap-break-word">{nombre}</h3>
          <p className="text-m3-body-md">{describirTanda(tanda)}</p>
          <p className="text-m3-body-sm text-on-surface-variant">
            {escribirCuandoSeCocino(cocinada_el, hoy)}
          </p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <IconButton ref={menu} className="size-12" aria-label={`Más acciones de ${nombre}`}>
              <EllipsisVertical aria-hidden="true" />
            </IconButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => onComer(tanda, menu.current)}>
              <Utensils aria-hidden="true" />
              Comí otra cantidad
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onAjustar(tanda, menu.current)}>
              <SlidersHorizontal aria-hidden="true" />
              Ajustar lo que queda
            </DropdownMenuItem>
            <DropdownMenuItem className="text-error" onSelect={() => onBorrar(tanda)}>
              <Trash2 aria-hidden="true" />
              Borrar
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="mt-auto flex flex-wrap items-center gap-1">
        <Button
          variant="tonal"
          size="lg"
          multilinea
          className="px-5"
          aria-label={`${comerUna}: ${nombre}`}
          // Ocupado y no deshabilitado: así no pierde el foco.
          aria-disabled={ocupada}
          aria-busy={ocupada}
          onClick={() => onComerUna(tanda)}
        >
          {ocupada ? <Spinner /> : null}
          {comerUna}
        </Button>
        <Button
          variant="text"
          size="lg"
          className="px-4"
          aria-label={`Planear: ${nombre}`}
          onClick={(e) => onPlanear(tanda, e.currentTarget)}
        >
          <CalendarPlus aria-hidden="true" />
          Planear
        </Button>
      </div>
    </li>
  )
}
