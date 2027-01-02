import {
  CalendarArrowUp,
  CookingPot,
  Copy,
  CopyPlus,
  EllipsisVertical,
  Pencil,
  RotateCcw,
  SkipForward,
  Trash2,
} from 'lucide-react'
import { useRef } from 'react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { IconButton } from '@/components/ui/icon-button'
import { ListItem } from '@/components/ui/list-item'
import { estadoDe, fueOtraCosa, type EstadoDeLaPlaneada, type Planeada } from '@/datos/plan'
import { detallesDeCocina, recetaPorCocinar } from '@/paginas/hoy/planeadas'

export interface AccionesDePlaneada {
  /** `origen` es el botón al que vuelve el foco al cerrar. */
  onEditar: (planeada: Planeada, origen: HTMLElement | null) => void
  onCopiar: (planeada: Planeada, origen: HTMLElement | null) => void
  onMover: (planeada: Planeada, origen: HTMLElement | null) => void
  onCocinar: (planeada: Planeada, origen: HTMLElement | null) => void
  onDuplicar: (planeada: Planeada) => void
  onSaltear: (planeada: Planeada, salteada: boolean) => void
  onBorrar: (planeada: Planeada) => void
}

interface Props extends AccionesDePlaneada {
  planeada: Planeada
  hoy: string
}

const NOMBRE_DEL_ESTADO: Record<EstadoDeLaPlaneada, string> = {
  planeada: 'Planeada',
  comida: 'Comida',
  salteada: 'Salteada',
  'sin-registrar': 'Sin registrar',
}

/** Una comida planeada, con su estado y su menú. Es un `<li>`. */
export function PlaneadaDelDia({
  planeada,
  hoy,
  onEditar,
  onCopiar,
  onMover,
  onCocinar,
  onDuplicar,
  onSaltear,
  onBorrar,
}: Props) {
  const boton = useRef<HTMLButtonElement>(null)
  const { nombre, dia, registro, salteada } = planeada
  const estado = fueOtraCosa(planeada)
    ? `Otra cosa: ${registro?.nombre}`
    : [
        NOMBRE_DEL_ESTADO[estadoDe(planeada, hoy)],
        // Lo que se comió pudo ser otra cantidad: la dice el registro.
        ...(registro ? [] : detallesDeCocina(planeada)),
      ].join(' · ')

  return (
    <li>
      <ListItem
        className="gap-2 py-2 pr-1"
        lines={1}
        headline={<span className="block wrap-break-word whitespace-normal">{nombre}</span>}
        supporting={<span className="block wrap-break-word whitespace-normal">{estado}</span>}
        trailing={
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <IconButton ref={boton} className="size-12" aria-label={`Acciones de ${nombre}`}>
                <EllipsisVertical aria-hidden="true" />
              </IconButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {!registro && !salteada && recetaPorCocinar(planeada) ? (
                <DropdownMenuItem onSelect={() => onCocinar(planeada, boton.current)}>
                  <CookingPot aria-hidden="true" />
                  Cociné esto
                </DropdownMenuItem>
              ) : null}
              {registro ? null : (
                <DropdownMenuItem onSelect={() => onEditar(planeada, boton.current)}>
                  <Pencil aria-hidden="true" />
                  Editar
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onSelect={() => onCopiar(planeada, boton.current)}>
                <Copy aria-hidden="true" />
                Copiar a otro día
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => onDuplicar(planeada)}>
                <CopyPlus aria-hidden="true" />
                Duplicar
              </DropdownMenuItem>
              {registro ? null : (
                <DropdownMenuItem onSelect={() => onMover(planeada, boton.current)}>
                  <CalendarArrowUp aria-hidden="true" />
                  Mover
                </DropdownMenuItem>
              )}
              {!registro && salteada ? (
                <DropdownMenuItem onSelect={() => onSaltear(planeada, false)}>
                  <RotateCcw aria-hidden="true" />
                  Deshacer salteo
                </DropdownMenuItem>
              ) : null}
              {/* Lo de un día que no llegó se mueve o se borra: todavía no hay nada que saltear. */}
              {!registro && !salteada && dia <= hoy ? (
                <DropdownMenuItem onSelect={() => onSaltear(planeada, true)}>
                  <SkipForward aria-hidden="true" />
                  Saltear
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuItem className="text-error" onSelect={() => onBorrar(planeada)}>
                <Trash2 aria-hidden="true" />
                Borrar
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        }
      />
    </li>
  )
}
