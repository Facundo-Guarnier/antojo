import { sumarDias } from '@/lib/dia'
import { parsearFecha } from '@/lib/fechas'
import { lunesDe } from '@/lib/semana'
import { diaCorto, mesDe } from '@/paginas/semana/semanaDeLaVista'

export interface Rango {
  desde: string
  hasta: string
}
export type Opcion = 'esta' | 'proxima' | 'a-mano'

/** El de la base: `hasta - desde <= 31`. */
const MAXIMO_DE_DIAS = 31

/** De hoy al domingo, o la semana que viene entera. */
export function rangoDe(opcion: Exclude<Opcion, 'a-mano'>, hoy: string): Rango {
  const domingo = sumarDias(lunesDe(hoy), 6)
  return opcion === 'esta'
    ? { desde: hoy, hasta: domingo }
    : { desde: sumarDias(domingo, 1), hasta: sumarDias(domingo, 7) }
}

/** Con qué abre: lo que queda de la lista que ya hay o, si no hay o ya pasó, la semana que tiene más sentido. */
export function rangoInicial(actual: Rango | null, hoy: string): Rango & { opcion: Opcion } {
  const deFabrica = hoy === sumarDias(lunesDe(hoy), 6) ? 'proxima' : 'esta'
  if (!actual || actual.hasta < hoy) return { opcion: deFabrica, ...rangoDe(deFabrica, hoy) }
  const queda = { desde: actual.desde < hoy ? hoy : actual.desde, hasta: actual.hasta }
  const igual = (['esta', 'proxima'] as const).find((opcion) => {
    const { desde, hasta } = rangoDe(opcion, hoy)
    return desde === queda.desde && hasta === queda.hasta
  })
  return { opcion: igual ?? 'a-mano', ...queda }
}

/** Qué tiene de malo, o `null`. */
export function errorDelRango({ desde, hasta }: Rango, hoy: string): string | null {
  if (!parsearFecha(desde) || !parsearFecha(hasta)) return 'Completá las dos fechas.'
  if (desde < hoy) return 'Tiene que empezar hoy o después.'
  if (hasta < desde) return 'La segunda fecha tiene que ser igual o posterior a la primera.'
  if (sumarDias(desde, MAXIMO_DE_DIAS) < hasta) return 'Como máximo, un mes.'
  return null
}

/** «9 al 15 de marzo», «30 de marzo al 5 de abril», «viernes 13 de marzo» */
export function escribirRango({ desde, hasta }: Rango): string {
  if (desde === hasta) return `${diaCorto(desde)} de ${mesDe(desde)}`
  const numero = (dia: string) => String(Number(dia.slice(8)))
  const mismoMes = desde.slice(0, 7) === hasta.slice(0, 7)
  const primero = mismoMes ? numero(desde) : `${numero(desde)} de ${mesDe(desde)}`
  return `${primero} al ${numero(hasta)} de ${mesDe(hasta)}`
}
