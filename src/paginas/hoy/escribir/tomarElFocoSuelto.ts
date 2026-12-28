/**
 * Lleva el foco a `destino` solo si quedó suelto: lo que lo tenía ya no está, y lo tomó la página o el panel de afuera. Si lo
 * tiene otra cosa, como la pestaña que se acaba de tocar, no se lo saca.
 */
export function tomarElFocoSuelto(destino: HTMLElement | null) {
  if (destino && document.activeElement?.contains(destino)) destino.focus()
}
