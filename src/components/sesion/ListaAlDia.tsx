import { useEffect } from 'react'
import { toast } from '@/components/ui/sonner'
import { useLista, useListaAlDia } from '@/datos/lista'
import { hayCambiosSoloEnMemoria } from '@/lib/almacen-local'

const avisarRechazo = (nombre: string | null) =>
  toast.error(
    nombre
      ? `No se pudo guardar el cambio en «${nombre}». La lista quedó como estaba.`
      : 'Un cambio de la lista no se pudo guardar.',
    { duration: 10_000 }
  )

/** Con la app abierta, en cualquier pantalla: sube lo anotado sin conexión y deja la lista lista para usarla sin señal. */
export default function ListaAlDia({ cuenta }: { cuenta: string }) {
  useListaAlDia(cuenta, avisarRechazo)
  const { sinRed, fallo } = useLista(cuenta).vista
  // Con red se suben enseguida: avisar sería un parpadeo.
  const sePerderian = (sinRed || fallo !== null) && hayCambiosSoloEnMemoria()
  useEffect(() => {
    if (!sePerderian) return
    const aviso = toast.warning(
      'No hay espacio en el dispositivo para guardar los cambios de la lista. No cierres la app hasta tener conexión.',
      { duration: Infinity }
    )
    return () => void toast.dismiss(aviso)
  }, [sePerderian])
  return null
}
