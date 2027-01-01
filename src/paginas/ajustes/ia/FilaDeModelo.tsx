import { Trash2 } from 'lucide-react'
import { useId, useRef } from 'react'
import { TACTIL } from '@/components/eventos/tactil'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/circular-progress'
import { IconButton } from '@/components/ui/icon-button'
import { RadioGroupItem } from '@/components/ui/radio-group'
import {
  ErrorDeIA,
  nombreDelModelo,
  nombreDelProveedor,
  useProbarModeloIA,
  type ModeloIA,
} from '@/datos/ia'
import { formatearFecha, parsearInstante } from '@/lib/fechas'

interface Props {
  modelo: ModeloIA
  tieneClave: boolean
  onBorrar: () => void
}

/** Un modelo con su prueba. Va adentro de un `RadioGroup`: marcarlo es elegirlo. */
export function FilaDeModelo({ modelo, tieneClave, onBorrar }: Props) {
  const id = useId()
  const candado = useRef(false)
  const { mutate, isPending, isSuccess, error } = useProbarModeloIA()
  const nombre = nombreDelModelo(modelo)
  const proveedor = nombreDelProveedor(modelo.proveedor)
  const probado = modelo.probado_en ? parsearInstante(modelo.probado_en) : null

  function estado(): string {
    if (!tieneClave) return `Falta tu clave de ${proveedor}.`
    if (isPending) return 'Probando…'
    if (error) {
      return error instanceof ErrorDeIA ? error.message : 'No se pudo probar. Probá de nuevo.'
    }
    if (isSuccess) return 'Funciona.'
    return probado ? `Probado el ${formatearFecha(probado)}.` : 'Sin probar.'
  }

  function probar() {
    if (candado.current) return
    candado.current = true
    mutate(modelo.id, {
      onSettled: () => {
        candado.current = false
      },
    })
  }

  return (
    <div className="flex flex-col rounded-sm bg-surface-container-highest py-1 pr-2 pl-4">
      <div className="flex min-h-12 items-center gap-3">
        <RadioGroupItem id={id} value={modelo.id} aria-describedby={`${id}-estado`} />
        <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer py-2">
          <span className="block text-m3-body-lg wrap-anywhere">{nombre}</span>
          <span className="block text-m3-body-sm wrap-anywhere text-on-surface-variant">
            {modelo.nombre ? `${proveedor} · ${modelo.modelo}` : proveedor}
          </span>
        </label>
        <IconButton
          className={`relative ${TACTIL}`}
          aria-label={`Quitar ${nombre}`}
          onClick={onBorrar}
        >
          <Trash2 aria-hidden="true" />
        </IconButton>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-2 pl-8">
        <p
          id={`${id}-estado`}
          role="status"
          className={`min-w-24 flex-1 py-1 text-m3-body-sm ${error && tieneClave && !isPending ? 'text-error' : 'text-on-surface-variant'}`}
        >
          {estado()}
        </p>
        {tieneClave ? (
          <Button
            variant="text"
            size="lg"
            className="px-4"
            aria-label={`Probar ${nombre}`}
            // Ocupado y no deshabilitado: así no pierde el foco.
            aria-disabled={isPending}
            onClick={probar}
          >
            {isPending ? <Spinner /> : null}
            Probar
          </Button>
        ) : null}
      </div>
    </div>
  )
}
