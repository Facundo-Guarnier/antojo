import { toast } from '@/components/ui/sonner'
import { ErrorDeDatos } from '@/datos/cliente'
import { causaDeError } from '@/lib/causa-de-error'

/** Por qué no se pudo guardar y qué hacer, para mostrar arriba de los botones. */
export function mensajeAlGuardar(error: unknown): string {
  const motivo = error instanceof ErrorDeDatos ? error.motivo : null
  if (motivo === 'sin_consentimiento') {
    return 'No se guardó: ya no está tu consentimiento. Lo que escribiste sigue acá. Podés darlo en otra pestaña y volver a guardar.'
  }
  if (motivo === 'alimento_no_disponible') {
    return 'No se guardó: uno de los alimentos ya no existe. Quitalo y volvé a guardar.'
  }
  if (motivo === 'no_existe') {
    return 'No se guardó: ya no está. Puede haberse borrado desde otro dispositivo. Lo que escribiste sigue acá.'
  }
  if (motivo === 'dato_invalido') {
    return 'No se guardó: hay un valor que no se puede usar. Revisalos y volvé a guardar.'
  }
  switch (causaDeError(error)) {
    case 'sin-conexion':
      return 'No se pudo guardar porque no hay conexión. Lo que escribiste sigue acá.'
    case 'sin-permiso':
      return 'No se guardó: tu sesión ya no tiene permiso. Copiá lo que escribiste antes de volver a entrar.'
    default:
      return 'No se pudo guardar. Lo que escribiste sigue acá: probá de nuevo en un momento.'
  }
}

/** Para una acción sin formulario: el aviso con «Reintentar». */
export function avisarFallo(error: unknown, mensaje: string, reintentar: () => void) {
  const sinConexion = causaDeError(error) === 'sin-conexion'
  toast.error(sinConexion ? `${mensaje} Revisá tu conexión.` : mensaje, {
    action: { label: 'Reintentar', onClick: reintentar },
  })
}
