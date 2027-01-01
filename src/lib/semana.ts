import { sumarDias } from '@/lib/dia'
import { parsearFecha } from '@/lib/fechas'

/** El lunes de la semana de un día. */
export function lunesDe(dia: string): string {
  const fecha = parsearFecha(dia)
  if (!fecha) throw new RangeError('Fecha inválida')
  return sumarDias(dia, -((fecha.getDay() + 6) % 7))
}

/** Los siete días de una semana, de lunes a domingo. */
export function diasDeLaSemana(lunes: string): string[] {
  return Array.from({ length: 7 }, (_, i) => sumarDias(lunes, i))
}
