import { Minus, Plus, X } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'
import {
  escribirCantidad,
  escribirGramos,
  escribirKcal,
  leerCantidad,
} from '@/components/alimentos/cantidades'
import {
  aporteDe,
  conUnPaso,
  EN_GRAMOS,
  medir,
  type Renglon,
} from '@/components/alimentos/renglones'
import { Campo } from '@/components/campo'
import { cardVariants } from '@/components/ui/card'
import { IconButton } from '@/components/ui/icon-button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { ETIQUETA_DEL_ESTADO } from '@/datos/alimentos'
import { cn } from '@/lib/utils'

interface Props {
  renglon: Renglon
  ocultarNumeros: boolean
  onEscribir: (texto: string) => void
  onPaso: (sentido: 1 | -1) => void
  onMedida: (medida: string) => void
  onQuitar: () => void
  /** Enter en la cantidad: ya está, se sigue con otro alimento. */
  onListo: () => void
  /** Debajo de la cantidad, a todo el ancho. */
  children?: ReactNode
}

/** `aria-disabled` y no `disabled`: al llegar al tope el botón conserva el foco. */
const TOPE = 'aria-disabled:opacity-(--md-disabled-content)'

/** Un alimento de la lista con su cantidad. Es un `<li>`: va adentro de una lista. */
export function RenglonDeAlimento({
  renglon,
  ocultarNumeros,
  onEscribir,
  onPaso,
  onMedida,
  onQuitar,
  onListo,
  children,
}: Props) {
  const { alimento, porciones, medida, texto } = renglon
  const { nombre } = alimento
  const id = useId()
  const [escribiendo, setEscribiendo] = useState(false)
  const medido = medir(renglon)
  const aporte = aporteDe(renglon)
  // Mientras se escribe el campo pasa por vacío: el error espera a que se salga.
  const conError = !medido && !escribiendo

  return (
    <li
      // Recibe el foco cuando se quita el de al lado.
      tabIndex={-1}
      aria-labelledby={`${id}-nombre`}
      className={cn(
        cardVariants({ variant: 'tonal' }),
        'grid grid-cols-[1fr_auto] items-center gap-x-2 gap-y-2 py-2 pr-2 pl-4 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-hidden @xl:grid-cols-[1fr_auto_auto]'
      )}
    >
      <div className="min-w-0">
        <p id={`${id}-nombre`} className="text-m3-title-sm wrap-break-word">
          {nombre}
        </p>
        <p className="text-m3-body-sm text-on-surface-variant">
          {ETIQUETA_DEL_ESTADO[alimento.estado]}
          <span aria-live="polite">
            {medido ? ` · ${escribirGramos(medido.gramos)}` : null}
            {aporte && !ocultarNumeros ? ` · ${escribirKcal(aporte.kcal)}` : null}
          </span>
        </p>
      </div>

      <div className="col-span-2 row-start-2 flex flex-wrap items-center gap-1 pr-2 @xl:col-span-1 @xl:col-start-2 @xl:row-start-1 @xl:pr-0">
        <IconButton
          variant="tonal"
          aria-label={`Menos ${nombre}`}
          aria-disabled={!conUnPaso(renglon, -1)}
          className={TOPE}
          onClick={() => onPaso(-1)}
        >
          <Minus aria-hidden="true" />
        </IconButton>
        <Campo
          etiqueta={<span className="sr-only">Cantidad de {nombre}</span>}
          containerClassName="w-20 shrink-0 gap-0"
          className="px-1 text-center"
          inputMode="decimal"
          autoComplete="off"
          enterKeyHint="next"
          value={texto}
          aria-invalid={conError}
          aria-describedby={conError ? `${id}-error` : undefined}
          onChange={(e) => onEscribir(e.target.value)}
          onFocus={(e) => {
            setEscribiendo(true)
            e.target.select()
          }}
          onBlur={() => {
            setEscribiendo(false)
            const cantidad = leerCantidad(texto)
            if (cantidad !== null && escribirCantidad(cantidad) !== texto) {
              onEscribir(escribirCantidad(cantidad))
            }
          }}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            // También enviaría el formulario que lo contiene.
            e.preventDefault()
            if (medido) onListo()
          }}
        />
        <IconButton
          variant="tonal"
          aria-label={`Más ${nombre}`}
          aria-disabled={!conUnPaso(renglon, 1)}
          className={TOPE}
          onClick={() => onPaso(1)}
        >
          <Plus aria-hidden="true" />
        </IconButton>
        {porciones.length > 0 ? (
          <Select value={medida} onValueChange={onMedida}>
            <SelectTrigger
              aria-label={`Medida de ${nombre}`}
              className="ml-1 min-w-24 flex-1 gap-2 px-3 text-left @xl:w-44 @xl:flex-none [&>svg]:shrink-0"
            >
              <SelectValue>
                {porciones.find((p) => p.clave === medida)?.nombre ?? 'gramos'}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {porciones.map((p) => (
                <SelectItem key={p.clave} value={p.clave}>
                  {p.nombre} ({escribirGramos(p.gramos)})
                </SelectItem>
              ))}
              <SelectItem value={EN_GRAMOS}>gramos</SelectItem>
            </SelectContent>
          </Select>
        ) : (
          <span className="ml-1 px-3 text-m3-body-lg @xl:w-44">gramos</span>
        )}
      </div>

      <IconButton
        className="col-start-2 row-start-1 self-start @xl:col-start-3 @xl:self-center"
        aria-label={`Quitar ${nombre}`}
        onClick={onQuitar}
      >
        <X aria-hidden="true" />
      </IconButton>

      {conError ? (
        <p id={`${id}-error`} className="col-span-full pb-1 text-m3-body-sm text-error">
          {leerCantidad(texto) === null
            ? 'Poné una cantidad mayor que cero, por ejemplo 1,5.'
            : 'Es más de lo que se puede guardar. Probá con una cantidad menor.'}
        </p>
      ) : null}
      {children ? <div className="col-span-full min-w-0">{children}</div> : null}
    </li>
  )
}
