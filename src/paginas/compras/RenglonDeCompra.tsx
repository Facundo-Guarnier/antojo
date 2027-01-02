import { Circle, CircleCheck, EllipsisVertical, Pencil, Trash2 } from 'lucide-react'
import { useRef } from 'react'
import { TACTIL } from '@/components/eventos/tactil'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { IconButton } from '@/components/ui/icon-button'
import { ListItem } from '@/components/ui/list-item'
import { faltaMas, type ItemDeLista } from '@/datos/lista'
import { cn } from '@/lib/utils'
import { avisoDeQueFalta, cantidadDe } from '@/paginas/compras/cantidades'
import { idDelRenglon } from '@/paginas/compras/secciones'

export interface AccionesDelRenglon {
  onTachar: (item: ItemDeLista, tachar: boolean) => void
  onCorregir: (item: ItemDeLista, origen: HTMLElement | null) => void
  onQuitar: (item: ItemDeLista) => void
}

/** Una cosa para comprar. Toda la fila tacha; lo demás está en el menú. Es un `<li>`. */
export function RenglonDeCompra({
  item,
  onTachar,
  onCorregir,
  onQuitar,
}: AccionesDelRenglon & { item: ItemDeLista }) {
  const boton = useRef<HTMLButtonElement>(null)
  const falta = faltaMas(item)
  // Si hace falta más, tocarlo es comprar lo que falta: vuelve a estar sin tachar.
  const tachado = item.tachado_en !== null && !falta
  const cantidad = cantidadDe(item)
  const Icono = tachado ? CircleCheck : Circle

  return (
    <li className="flex items-center pr-2">
      <ListItem
        id={idDelRenglon(item.id)}
        role="checkbox"
        aria-checked={tachado}
        onClick={() => onTachar(item, !tachado)}
        className="min-w-0 flex-1 rounded-lg pr-2"
        leading={<Icono aria-hidden="true" className={cn('size-6', tachado && 'text-primary')} />}
        headline={
          <span
            className={cn(
              'block wrap-break-word whitespace-normal',
              tachado && 'text-on-surface-variant line-through'
            )}
          >
            {item.nombre}
          </span>
        }
        supporting={
          cantidad || falta ? (
            <>
              {cantidad ? (
                <span className="block wrap-break-word whitespace-normal">{cantidad}</span>
              ) : null}
              {falta ? (
                <span className="block whitespace-normal text-on-surface">
                  {avisoDeQueFalta(item)}
                </span>
              ) : null}
            </>
          ) : undefined
        }
      />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <IconButton ref={boton} className={TACTIL} aria-label={`Acciones de ${item.nombre}`}>
            <EllipsisVertical aria-hidden="true" />
          </IconButton>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => onCorregir(item, boton.current)}>
            <Pencil aria-hidden="true" />
            Corregir la cantidad
          </DropdownMenuItem>
          <DropdownMenuItem className="text-error" onSelect={() => onQuitar(item)}>
            <Trash2 aria-hidden="true" />
            Quitar de la lista
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  )
}
