import { z } from '@/lib/validacion'
import { sumarDias } from '@/lib/dia'
import { formatearFecha, parsearFecha } from '@/lib/fechas'

/** Antes de esto es un año a medio escribir. */
export const PRIMER_DIA = '2000-01-01'

const unDia = z.string().refine((texto) => parsearFecha(texto) !== null)

/** El día del parámetro `dia` o del campo de fecha. `null` si no es una fecha, o es un día que no llegó. */
export function leerDia(texto: string | null, hoy: string): string | null {
  const leido = unDia.safeParse(texto)
  return leido.success && leido.data >= PRIMER_DIA && leido.data <= hoy ? leido.data : null
}

/** «sábado, 26 de diciembre», con el año si no es el actual. */
export function fechaLarga(dia: string, hoy: string): string {
  const fecha = parsearFecha(dia)
  if (!fecha) return dia
  return formatearFecha(fecha, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...(dia.slice(0, 4) === hoy.slice(0, 4) ? {} : { year: 'numeric' }),
  })
}

/** «hoy», «ayer» o la fecha larga: para nombrar el día en una frase. */
export function nombreDelDia(dia: string, hoy: string): string {
  if (dia === hoy) return 'hoy'
  if (dia === sumarDias(hoy, -1)) return 'ayer'
  return fechaLarga(dia, hoy)
}

export const conMayuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1)
