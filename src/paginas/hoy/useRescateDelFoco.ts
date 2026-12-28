import { useEffect, useEffectEvent, useRef, type FocusEvent } from 'react'

const AL_CERRARSE_EL_DIALOGO = 400

/**
 * Si al cambiar `mostrado` desaparece lo que tenía el foco, lo lleva a `destino` en vez de dejarlo al principio de la
 * página. Devuelve el `onFocus` del contenedor.
 */
export function useRescateDelFoco(mostrado: unknown, destino: () => HTMLElement | null) {
  const ultimo = useRef<Element | null>(null)
  const rescatar = useEffectEvent(() => {
    if (document.activeElement === document.body) destino()?.focus({ preventScroll: true })
  })
  useEffect(() => {
    if (!ultimo.current || ultimo.current.isConnected) return
    ultimo.current = null
    rescatar()
    // Si la confirmación todavía se está cerrando, el foco se pierde recién cuando termina.
    const reloj = setTimeout(() => rescatar(), AL_CERRARSE_EL_DIALOGO)
    return () => clearTimeout(reloj)
  }, [mostrado])

  return (evento: FocusEvent) => {
    ultimo.current = evento.target
  }
}
