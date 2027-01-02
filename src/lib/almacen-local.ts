/**
 * La copia de la lista de compras en el dispositivo, para usarla sin señal. Es lo único que se guarda acá.
 *
 * Va en `localStorage` y no en IndexedDB: se escribe en el acto, así lo tachado ya está guardado aunque el teléfono cierre la
 * app en ese instante, y se borra en el acto al cerrar la sesión, antes de irse de la página. La lista pesa pocos KB. Cada
 * cambio sin subir tiene su propia clave, así dos pestañas pueden agregar y sacar a la vez sin pisarse.
 *
 * Este módulo está en el arranque: la forma de lo guardado la conoce `src/datos/lista/`, que se baja aparte.
 */
const PREFIJO = 'antojo:lista:'
/** Se supo que la sesión no está: la copia queda, pero no se muestra hasta que vuelva a entrar esa cuenta. */
const CERRADA = 'antojo:lista-cerrada'

/** Lo que no se pudo escribir (sin espacio, o almacenamiento bloqueado): vale mientras la página siga abierta. */
const enMemoria = new Map<string, string>()

export function leer(clave: string): string | null {
  const enMano = enMemoria.get(clave)
  if (enMano !== undefined) return enMano
  try {
    return localStorage.getItem(clave)
  } catch {
    return null
  }
}

export function escribir(clave: string, valor: string): void {
  try {
    localStorage.setItem(clave, valor)
    enMemoria.delete(clave)
  } catch {
    enMemoria.set(clave, valor)
  }
}

export function borrar(clave: string): void {
  enMemoria.delete(clave)
  try {
    localStorage.removeItem(clave)
  } catch {
    // Con el almacenamiento bloqueado no hay nada que borrar.
  }
}

/** En orden. */
export function clavesQueEmpiezanCon(prefijo: string): string[] {
  const claves = new Set(enMemoria.keys())
  try {
    for (let i = 0; i < localStorage.length; i++) claves.add(localStorage.key(i)!)
  } catch {
    // Igual que arriba.
  }
  return [...claves].filter((c) => c.startsWith(prefijo)).sort()
}

export const claveDeLaCopia = (cuenta: string) => `${PREFIJO}${cuenta}:copia`
export const prefijoDeCambios = (cuenta: string) => `${PREFIJO}${cuenta}:cambio:`

export const cambiosSinSubir = (cuenta: string) =>
  clavesQueEmpiezanCon(prefijoDeCambios(cuenta)).length

/** Hay cambios sin subir que no entraron en el dispositivo: recargar o cerrar la app los pierde. */
export const hayCambiosSoloEnMemoria = (): boolean =>
  [...enMemoria.keys()].some((c) => c.startsWith(PREFIJO) && c.includes(':cambio:'))

/** De quién es la lista que se puede mostrar sin conexión, o `null` si no hay ninguna. */
export function cuentaConCopia(): string | null {
  if (leer(CERRADA) !== null) return null
  for (const clave of clavesQueEmpiezanCon(PREFIJO)) {
    const cuenta = clave.slice(PREFIJO.length).split(':')[0]
    if (leer(claveDeLaCopia(cuenta)) !== null || cambiosSinSubir(cuenta) > 0) return cuenta
  }
  return null
}

/** Con `cerrada`, `cuentaConCopia` no la ofrece. */
export function marcarSesion(cerrada: boolean): void {
  if (!cerrada) borrar(CERRADA)
  else if (clavesQueEmpiezanCon(PREFIJO).length > 0) escribir(CERRADA, '1')
}

/** Cambia cada vez que se cierra la sesión. Queda guardada: una pestaña congelada no recibe los avisos de las otras. */
const CIERRE = 'antojo:cierre'
let cierreConocido = leer(CIERRE)

/** Para las otras pestañas: el pase que tienen en memoria sigue andando unos minutos después de cerrar la sesión. */
export function avisarCierre(): void {
  cierreConocido = crypto.randomUUID()
  escribir(CIERRE, cierreConocido)
}

/** Otra pestaña cerró la sesión con esta página abierta. No se guarda ni se muestra nada más hasta recargarla. */
export const sesionCerradaDesdeQueSeAbrio = (): boolean => leer(CIERRE) !== cierreConocido

/** Avisa cuando otra pestaña cierra la sesión. Devuelve cómo dejar de escuchar. */
export function alCerrarEnOtraPestana(avisar: () => void): () => void {
  const alCambiar = ({ key }: StorageEvent) => {
    if (key === CIERRE) avisar()
  }
  window.addEventListener('storage', alCambiar)
  return () => window.removeEventListener('storage', alCambiar)
}

/** Borrar la copia cuando queda vacía no es lo mismo que cerrarla: a las otras pestañas se les avisa aparte. */
const SENAL = 'antojo:lista-borrada'

type Aviso = (deOtraPestana: boolean) => void
const oyentes = new Set<Aviso>()

/** Avisa cuando se borra una copia, también desde otra pestaña. Devuelve cómo dejar de escuchar. */
export function alBorrarCopias(avisar: Aviso): () => void {
  const deOtraPestana = ({ key, newValue }: StorageEvent) => {
    if (key === null || (key === SENAL && newValue !== null)) avisar(true)
  }
  oyentes.add(avisar)
  window.addEventListener('storage', deOtraPestana)
  return () => {
    oyentes.delete(avisar)
    window.removeEventListener('storage', deOtraPestana)
  }
}
/** Borra las copias y los cambios sin subir. Con `salvo`, menos los de esa cuenta. */
export function borrarCopias({ salvo }: { salvo?: string } = {}): void {
  const aBorrar = clavesQueEmpiezanCon(PREFIJO).filter(
    (clave) => salvo === undefined || !clave.startsWith(`${PREFIJO}${salvo}:`)
  )
  aBorrar.forEach(borrar)
  if (salvo !== undefined) return
  borrar(CERRADA)
  escribir(SENAL, String(Date.now()))
  borrar(SENAL)
  oyentes.forEach((avisar) => avisar(false))
}
