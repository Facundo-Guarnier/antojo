import { Check } from 'lucide-react'
import type { Guardado } from '@/paginas/hoy/useGuardadoSolo'

const TEXTO = { guardando: 'Guardando…', guardado: 'Guardado', fallo: 'Sin guardar' }

/** Al lado de cada cosa que se guarda sola, para que se vea cuál quedó. */
export function EstadoDeGuardado({ estado }: { estado: Guardado }) {
  return (
    <span
      role="status"
      className="ml-auto inline-flex shrink-0 items-center gap-1 text-m3-label-md text-on-surface-variant"
    >
      {estado === 'guardado' ? <Check className="size-4" aria-hidden="true" /> : null}
      {estado ? TEXTO[estado] : null}
    </span>
  )
}
