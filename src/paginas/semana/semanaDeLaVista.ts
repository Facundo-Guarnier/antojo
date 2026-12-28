import { sumarDias } from '@/lib/dia'
import { formatearFecha, parsearFecha } from '@/lib/fechas'
import { diasDeLaSemana, lunesDe } from '@/lib/semana'
import { conMayuscula, leerDia, nombreDelDia } from '@/paginas/hoy/diaDeLaVista'

export const PRIMER_LUNES = '2000-01-03'
/** Más adelante es un año mal escrito. */
export const ULTIMO_LUNES = '2099-12-28'

/** El lunes del parámetro `desde`: si trae otro día, el de su semana. Si no sirve, el de la semana actual. */
export function leerSemana(texto: string | null, hoy: string): string {
  const dia = leerDia(texto, sumarDias(ULTIMO_LUNES, 6))
  const lunes = dia && lunesDe(dia)
  return lunes && lunes >= PRIMER_LUNES ? lunes : lunesDe(hoy)
}

function escribir(dia: string, opciones: Intl.DateTimeFormatOptions): string {
  const fecha = parsearFecha(dia)
  return fecha ? formatearFecha(fecha, opciones) : dia
}

/** «marzo» */
export const mesDe = (dia: string) => escribir(dia, { month: 'long' })

/** «lunes 9» */
export const diaCorto = (dia: string) =>
  `${escribir(dia, { weekday: 'long' })} ${Number(dia.slice(8))}`

/** «9 al 15 de marzo», «30 de marzo al 5 de abril». Con el año si no es el actual. */
export function rangoDeLaSemana(lunes: string, hoy: string): string {
  const domingo = sumarDias(lunes, 6)
  const numero = (dia: string) => String(Number(dia.slice(8)))
  const mismoMes = lunes.slice(0, 7) === domingo.slice(0, 7)
  const desde = mismoMes ? numero(lunes) : `${numero(lunes)} de ${mesDe(lunes)}`
  const anio = domingo.slice(0, 4) === hoy.slice(0, 4) ? '' : ` de ${domingo.slice(0, 4)}`
  return `${desde} al ${numero(domingo)} de ${mesDe(domingo)}${anio}`
}

export function tituloDeLaSemana(lunes: string, hoy: string): string {
  const actual = lunesDe(hoy)
  if (lunes === actual) return 'Esta semana'
  if (lunes === sumarDias(actual, 7)) return 'La semana que viene'
  if (lunes === sumarDias(actual, -7)) return 'La semana pasada'
  return 'Semana'
}

/** «hoy», «ayer», «mañana» o la fecha larga: para nombrar el día en una frase. */
export const nombreDelDiaPlaneado = (dia: string, hoy: string) =>
  dia === sumarDias(hoy, 1) ? 'mañana' : nombreDelDia(dia, hoy)

/** «lunes 9, jueves 12 y viernes 13» */
export const enumerarDias = (dias: readonly string[]) =>
  new Intl.ListFormat('es', { type: 'conjunction' }).format([...dias].sort().map(diaCorto))

export const idDelDia = (dia: string) => `dia-${dia}`

/** Los siete días, listos para mostrar. */
export const diasParaMostrar = (lunes: string) =>
  diasDeLaSemana(lunes).map((dia) => ({
    dia,
    nombre: conMayuscula(diaCorto(dia)),
    mes: mesDe(dia),
  }))
