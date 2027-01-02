import { hayCambiosSoloEnMemoria } from '@/lib/almacen-local'
import { clienteDeConsultas } from '@/lib/consultas'

const CAMPO = 'input, textarea, select, [contenteditable="true"]'

/** Los avisos de «¿salir sin guardar?» que ya tienen los formularios: se les pregunta sin irse. */
function algunoFrenariaLaRecarga(): boolean {
  const evento = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(evento)
  return evento.defaultPrevented
}

/** Si recargar ahora perdería algo o interrumpiría a la persona. */
export function estaEscribiendo(): boolean {
  return (
    Boolean(document.activeElement?.matches(CAMPO)) ||
    document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]') !== null ||
    document.querySelector('[data-sin-guardar="true"]') !== null ||
    clienteDeConsultas.isMutating() > 0 ||
    hayCambiosSoloEnMemoria() ||
    algunoFrenariaLaRecarga()
  )
}
