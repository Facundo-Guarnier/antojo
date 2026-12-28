import { useEffect, useEffectEvent, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/circular-progress'
import { cn } from '@/lib/utils'

interface Props {
  texto: string
  /** De `useFalloConReintento`: el aviso sigue puesto mientras se vuelve a pedir. */
  reintentando: boolean
  onReintentar: () => void
  /** A dónde va el foco si estaba acá y el aviso se fue porque llegaron los datos. */
  destino: () => HTMLElement | null
  /** Del texto. */
  className?: string
}

/** Una línea para lo secundario que no se pudo traer: lo principal se sigue viendo. */
export function AvisoConReintento({
  texto,
  reintentando,
  onReintentar,
  destino,
  className,
}: Props) {
  const tuvoElFoco = useRef(false)
  const alIrse = useEffectEvent(() => {
    if (tuvoElFoco.current && document.activeElement === document.body) {
      destino()?.focus({ preventScroll: true })
    }
  })
  useEffect(() => () => alIrse(), [])

  return (
    <div
      className="flex flex-wrap items-center gap-x-2"
      onFocus={() => {
        tuvoElFoco.current = true
      }}
    >
      <p role="status" className={cn('text-m3-body-sm text-on-surface-variant', className)}>
        {texto}
      </p>
      <Button
        type="button"
        variant="text"
        size="lg"
        className="px-4"
        // Ocupado y no deshabilitado: así no pierde el foco.
        aria-disabled={reintentando}
        aria-busy={reintentando}
        onClick={() => {
          if (!reintentando) onReintentar()
        }}
      >
        {reintentando ? <Spinner /> : null}
        Reintentar
      </Button>
    </div>
  )
}
