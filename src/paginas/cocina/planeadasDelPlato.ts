import type { Planeada } from '@/datos/plan'
import { MARGEN } from '@/datos/tandas'
import { faltaResolver } from '@/paginas/hoy/planeadas'

/** Hasta cuántos días para adelante se busca lo planeado que puede salir de una tanda. */
export const DIAS_A_MIRAR = 14

/** Las del mismo plato que faltan resolver y no salen ya de otra tanda. */
export const planeadasDelPlato = (plan: readonly Planeada[], comida_id: string, hoy: string) =>
  plan.filter((p) => p.comida_id === comida_id && p.tanda_id === null && faltaResolver(p, hoy))

/** Las que alcanzan con esas porciones, por fecha. `primera` es desde la que se cocina: va antes que las demás. */
export function lasQueAlcanzan(
  planeadas: readonly Planeada[],
  porciones: number,
  primera?: string
): Set<string> {
  const enOrden = [...planeadas].sort((a, b) => Number(b.id === primera) - Number(a.id === primera))
  const elegidas = new Set<string>()
  let quedan = porciones
  for (const p of enOrden) {
    if (p.porciones > quedan + MARGEN) continue
    quedan -= p.porciones
    elegidas.add(p.id)
  }
  return elegidas
}
