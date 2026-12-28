import { normalizar } from '@/datos/alimentos'
import type { TipoDeEvento } from '@/datos/eventos'
import { parsearFecha } from '@/lib/fechas'
import { z } from '@/lib/validacion'
import { PRIMER_DIA } from '@/paginas/hoy/diaDeLaVista'

/** Más allá es un año a medio escribir. */
export const ULTIMO_DIA = '2099-12-31'
/** Los topes de la base son 12 criterios y 1000 letras entre todos. */
export const MAXIMO_DE_CRITERIOS = 12
const LARGO_DE_UN_CRITERIO = 80

export interface BorradorDeEvento {
  tipo: TipoDeEvento | null
  dia: string
  hora: string
  nombre: string
  criterios: string[]
  /** Lo escrito que todavía no se agregó. */
  criterio: string
}

/** El día de un evento, que puede no haber llegado. `null` si no es una fecha que sirva. */
export function leerDiaDelEvento(texto: string | null): string | null {
  if (texto === null || !parsearFecha(texto)) return null
  return texto >= PRIMER_DIA && texto <= ULTIMO_DIA ? texto : null
}

const unDia = z.string().refine((t) => leerDiaDelEvento(t) !== null, 'Poné el día.')

const nombreOpcional = z
  .string()
  .trim()
  .max(120, 'Es muy largo: entran hasta 120 letras.')
  .transform((texto) => (texto === '' ? null : texto))

/** Para comparar criterios: «Sin ajo» y «sin ajo» son el mismo. Uno que es solo un símbolo se compara tal cual. */
const clave = (texto: string) => normalizar(texto) || texto.trim()
export const esElMismo = (a: string, b: string) => clave(a) === clave(b)

/** La lista con uno más, sin repetir, o por qué no se puede. Uno vacío la deja como está. */
export function sumarCriterio(
  criterios: readonly string[],
  texto: string
): { criterios: string[]; error?: undefined } | { criterios?: undefined; error: string } {
  const nuevo = texto.trim().replace(/\s+/g, ' ')
  if (nuevo === '' || criterios.some((c) => esElMismo(c, nuevo))) {
    return { criterios: [...criterios] }
  }
  if (nuevo.length > LARGO_DE_UN_CRITERIO) {
    return { error: `Es muy largo: entran hasta ${LARGO_DE_UN_CRITERIO} letras.` }
  }
  if (criterios.length >= MAXIMO_DE_CRITERIOS) {
    return { error: `Entran hasta ${MAXIMO_DE_CRITERIOS}. Sacá alguno para sumar otro.` }
  }
  return { criterios: [...criterios, nuevo] }
}

/** Lo que se puede guardar, o qué falta en cada campo. Lo que quedó escrito sin agregar también cuenta. */
export function leerBorrador(b: BorradorDeEvento) {
  const errores: Record<string, string> = {}
  const dia = unDia.safeParse(b.dia)
  const nombre = nombreOpcional.safeParse(b.nombre)
  const { criterios, error } = sumarCriterio(b.criterios, b.criterio)
  if (!b.tipo) errores.tipo = 'Elegí qué es.'
  if (!dia.success) errores.dia = dia.error.issues[0].message
  if (!nombre.success) errores.nombre = nombre.error.issues[0].message
  if (error !== undefined) errores.criterio = error
  if (!b.tipo || !dia.success || !nombre.success || !criterios) return { errores, valor: null }
  return {
    errores,
    valor: { tipo: b.tipo, dia: dia.data, hora: b.hora || null, nombre: nombre.data, criterios },
  }
}
