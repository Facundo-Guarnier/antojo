import { EllipsisVertical, Pencil, RotateCcw, Trash2 } from 'lucide-react'
import { useRef } from 'react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { IconButton } from '@/components/ui/icon-button'
import { ListItem } from '@/components/ui/list-item'
import { sePuedeRepetir, type Registro } from '@/datos/registros'
import { horaEnZona } from '@/lib/dia'
import { parsearInstante } from '@/lib/fechas'
import { escribirPorciones } from '@/paginas/cocina/porciones'
import { describirRegistro, kcalDelRegistro } from '@/paginas/hoy/describirRegistro'

export interface AccionesDeRegistro {
  /** `origen` es el botón al que vuelve el foco al cerrar. */
  onEditar: (registro: Registro, origen: HTMLElement | null) => void
  onRepetir: (registro: Registro) => void
  onBorrar: (registro: Registro) => void
}

interface Props extends AccionesDeRegistro {
  registro: Registro
  ocultarNumeros: boolean
}

/** Una cosa comida, con su menú. Es un `<li>`. */
export function RegistroDelDia({ registro, ocultarNumeros, onEditar, onRepetir, onBorrar }: Props) {
  const boton = useRef<HTMLButtonElement>(null)
  const instante = parsearInstante(registro.comido_en)
  const pie = [
    instante ? horaEnZona(instante, registro.zona) : null,
    registro.tanda_porciones === null ? null : escribirPorciones(registro.tanda_porciones),
    ocultarNumeros ? null : kcalDelRegistro(registro),
  ].filter(Boolean)

  return (
    <li>
      <ListItem
        className="gap-2 py-3 pr-2"
        headline={
          <span className="block wrap-break-word whitespace-normal">{registro.nombre}</span>
        }
        supporting={
          <>
            <span className="block wrap-break-word whitespace-normal">
              {describirRegistro(registro)}
            </span>
            <span className="block text-m3-body-sm">{pie.join(' · ')}</span>
          </>
        }
        trailing={
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <IconButton ref={boton} aria-label={`Acciones de ${registro.nombre}`}>
                <EllipsisVertical aria-hidden="true" />
              </IconButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => onEditar(registro, boton.current)}>
                <Pencil aria-hidden="true" />
                Editar
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={!sePuedeRepetir(registro)}
                onSelect={() => onRepetir(registro)}
              >
                <RotateCcw aria-hidden="true" />
                {sePuedeRepetir(registro) ? 'Repetir ahora' : 'Repetir (falta un alimento)'}
              </DropdownMenuItem>
              <DropdownMenuItem className="text-error" onSelect={() => onBorrar(registro)}>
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
