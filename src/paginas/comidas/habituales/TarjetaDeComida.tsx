import { Archive, EllipsisVertical, Pencil, Star, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { cardVariants } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { IconButton } from '@/components/ui/icon-button'
import { totalesDeComida, useMarcarFavorita, type Comida } from '@/datos/comidas'
import type { Totales } from '@/lib/nutricion'
import { cn } from '@/lib/utils'
import { avisarFallo } from '@/paginas/comidas/formulario/fallos'
import { ETIQUETA_DEL_MOMENTO } from '@/paginas/comidas/momentos'
import { escribirValor, PRESENTACION } from '@/paginas/comidas/nutrientes'

interface Props {
  comida: Comida
  ocultarNumeros: boolean
  onArchivar: () => void
  onBorrar: () => void
}

/** Una comida habitual. Es un `<li>`: va adentro de una lista. */
export function TarjetaDeComida({ comida, ocultarNumeros, onArchivar, onBorrar }: Props) {
  const { id, nombre, momento, ingredientes } = comida
  const marcar = useMarcarFavorita()
  // Lo último que se tocó, sin esperar a que vuelva la lista. Si falló, lo que dice la base.
  const favorita = marcar.variables && !marcar.isError ? marcar.variables.favorita : comida.favorita
  const editar = `/comidas/${id}`

  const cambiarFavorita = (nueva: boolean) =>
    marcar.mutate(
      { id, favorita: nueva },
      {
        onError: (error) =>
          avisarFallo(error, `No se pudo cambiar «${nombre}».`, () => cambiarFavorita(nueva)),
      }
    )

  return (
    <li className={cn(cardVariants({ variant: 'tonal' }), 'flex flex-col gap-2 py-3 pr-2 pl-4')}>
      <div className="flex items-start gap-1">
        <div className="min-w-0 flex-1 pt-1.5">
          <h2 className="text-m3-title-md wrap-break-word">
            <Link
              to={editar}
              className="rounded-xs underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-hidden"
            >
              {nombre}
            </Link>
          </h2>
          {momento ? (
            <p className="text-m3-body-sm text-on-surface-variant">
              {ETIQUETA_DEL_MOMENTO[momento]}
            </p>
          ) : null}
        </div>
        <IconButton
          aria-label={`Favorita: ${nombre}`}
          selected={favorita}
          onClick={() => cambiarFavorita(!favorita)}
        >
          <Star aria-hidden="true" className={cn(favorita && 'fill-current')} />
        </IconButton>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <IconButton aria-label={`Acciones de ${nombre}`}>
              <EllipsisVertical aria-hidden="true" />
            </IconButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem asChild>
              <Link to={editar}>
                <Pencil aria-hidden="true" />
                Editar
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onArchivar}>
              <Archive aria-hidden="true" />
              Archivar
            </DropdownMenuItem>
            <DropdownMenuItem className="text-error" onSelect={onBorrar}>
              <Trash2 aria-hidden="true" />
              Borrar
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <p className="line-clamp-2 pr-2 text-m3-body-md text-on-surface-variant">
        {ingredientes.map((i) => i.alimento.nombre).join(' · ')}
      </p>
      {ocultarNumeros ? null : <TotalesEnUnaLinea totales={totalesDeComida(comida)} />}
    </li>
  )
}

const PRINCIPALES = ['kcal', 'proteinas_g', 'carbohidratos_g', 'grasas_g'] as const

/** Lo principal. Los ocho nutrientes están al abrir la comida. */
function TotalesEnUnaLinea({ totales }: { totales: Totales }) {
  return (
    <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 pr-2 text-m3-body-sm">
      {PRINCIPALES.map((n) => (
        <span key={n}>
          {n === 'kcal' ? null : (
            <span className="text-on-surface-variant">{PRESENTACION[n].etiqueta} </span>
          )}
          {n === 'kcal' && totales.kcal.valor === null
            ? 'Calorías sin dato'
            : escribirValor(n, totales[n].valor)}
        </span>
      ))}
      {PRINCIPALES.some((n) => totales[n].parcial) ? (
        <Badge variant="outline">Parcial</Badge>
      ) : null}
    </div>
  )
}
