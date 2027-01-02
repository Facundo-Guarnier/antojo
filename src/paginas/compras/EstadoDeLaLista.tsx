import { CloudOff } from 'lucide-react'
import type { VistaDeLaLista } from '@/datos/lista'
import { AvisoConReintento } from '@/paginas/hoy/AvisoConReintento'
import { ID_DE_LA_ZONA } from '@/paginas/hoy/volverElFoco'

const cambios = (n: number) => (n === 1 ? '1 cambio' : `${n} cambios`)

function queDecir({ sinRed, fallo, pendientes }: VistaDeLaLista): string | null {
  if (sinRed) {
    return pendientes > 0
      ? `Sin conexión: ${cambios(pendientes)} para subir`
      : 'Sin conexión. La lista se puede usar igual.'
  }
  if (fallo === null) return null
  const queda =
    pendientes > 0
      ? ` ${pendientes === 1 ? 'Queda' : 'Quedan'} ${cambios(pendientes)} para subir.`
      : ''
  if (fallo === 'sesion') return `No pudimos verificar tu sesión.${queda}`
  return `No pudimos poner la lista al día.${queda}`
}

/** Si lo que se ve ya está guardado. Con todo al día no dice nada. */
export function EstadoDeLaLista({
  vista,
  onReintentar,
}: {
  vista: VistaDeLaLista
  onReintentar: () => void
}) {
  const texto = queDecir(vista)
  if (texto === null) return null
  return (
    <div className="mb-2 flex items-center gap-2 rounded-lg bg-surface-container-high px-4 py-1">
      <CloudOff aria-hidden="true" className="size-5 shrink-0 text-on-surface-variant" />
      <div className="min-w-0 flex-1 [&>div]:justify-between">
        <AvisoConReintento
          texto={texto}
          className="text-m3-body-md"
          reintentando={false}
          onReintentar={onReintentar}
          destino={() => document.getElementById(ID_DE_LA_ZONA)}
        />
      </div>
    </div>
  )
}
