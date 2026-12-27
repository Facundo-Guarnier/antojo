import { usePreferencias } from '@/datos/preferencias'

/** Mientras no se sabe qué eligió la persona, se ocultan: mostrarlos un instante ya sería no respetarlo. */
export function useOcultarNumeros(): boolean {
  return usePreferencias().data?.ocultar_numeros ?? true
}
