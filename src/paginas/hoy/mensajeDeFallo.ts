import { ErrorDeDatos } from '@/datos/cliente'
import { causaDeError } from '@/lib/causa-de-error'

/** Por qué no se guardó y qué hacer. No dice qué se intentaba guardar: eso lo pone la pantalla. */
export function mensajeDeFallo(error: unknown): string {
  if (error instanceof ErrorDeDatos) {
    switch (error.motivo) {
      case 'alimento_no_disponible':
        return 'Uno de sus alimentos ya no está disponible. Armala de nuevo desde «Alimentos».'
      case 'sin_porciones':
        return 'No alcanza lo que queda en la heladera.'
      case 'tanda_no_disponible':
        return 'Ya no está en la heladera: puede haberse borrado desde otro dispositivo.'
      case 'tanda_cambiada':
        return 'Cambió desde otro dispositivo. Cerrá y volvé a abrirla para ver cuántas quedan.'
      case 'app_desactualizada':
        return 'Esta versión de la app quedó vieja. Recargá la página.'
      case 'comida_no_disponible':
        return 'Esa comida ya no está disponible.'
      case 'porciones_invalidas':
        return 'Revisá la cantidad de porciones.'
      case 'sin_consentimiento':
      case 'version_desactualizada':
        return 'Hace falta volver a aceptar el consentimiento. Recargá la página.'
      case 'plan_no_disponible':
      case 'no_existe':
        return 'Ya no está: puede haberse borrado desde otro dispositivo.'
    }
  }
  switch (causaDeError(error)) {
    case 'sin-conexion':
      return 'Revisá tu conexión y probá de nuevo.'
    case 'sin-permiso':
      return 'Tu sesión no tiene permiso. Recargá la página.'
    default:
      return 'Probá de nuevo en un momento.'
  }
}
