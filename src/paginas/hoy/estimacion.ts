import type { Tamano } from '@/datos/registros'
import { leer, unasKcal, unNombre } from '@/paginas/hoy/formularios'

export interface Estimacion {
  nombre: string
  tamano: Tamano | null
  /** Como se escribió. Vacío es «no lo sé». */
  kcal: string
}

export const ESTIMACION_VACIA: Estimacion = { nombre: '', tamano: null, kcal: '' }

/** Lo que se puede guardar, o `null` si algún campo no sirve. */
export function leerEstimacion({ nombre, tamano, kcal }: Estimacion) {
  const n = leer(unNombre, nombre)
  const k = leer(unasKcal, kcal)
  if (n.error !== undefined || k.error !== undefined) return null
  return { nombre: n.valor, tamano, kcal: k.valor }
}
