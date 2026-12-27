export const ID_DE_LA_ZONA = 'lo-que-comiste'

/** Al botón que abrió la hoja o, si ya no está (al editar, el registro se reemplaza), a la lista de lo comido. */
export function volverElFoco(origen: HTMLElement | null) {
  const destino = origen?.isConnected ? origen : document.getElementById(ID_DE_LA_ZONA)
  destino?.focus({ preventScroll: true })
}
