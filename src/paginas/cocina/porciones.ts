import { escribirCantidad, leerCantidad } from '@/components/alimentos/cantidades'
import { MARGEN, type Tanda } from '@/datos/tandas'
import type { Leido } from '@/paginas/hoy/formularios'
import { nombreDelDia } from '@/paginas/hoy/diaDeLaVista'

/** Con dos decimales: alcanza para leer un tercio. */
export const escribirNumero = (n: number) => escribirCantidad(Math.round(n * 100) / 100)

/** «1 porción», «media porción», «2,5 porciones» */
export function escribirPorciones(n: number): string {
  if (n === 0.5) return 'media porción'
  const numero = escribirNumero(n)
  return `${numero} ${numero === '1' ? 'porción' : 'porciones'}`
}

/** «Quedan 3 porciones», «Queda 1 porción», «Quedan 0,33 porciones» */
export function escribirLoQueQueda(quedan: number): string {
  const porciones = escribirPorciones(quedan)
  return `${porciones.endsWith('porción') ? 'Queda' : 'Quedan'} ${porciones}`
}

/** «Quedan 3 porciones · 2 planeadas» */
export const describirTanda = ({ quedan, reservadas }: Tanda) =>
  reservadas > 0
    ? `${escribirLoQueQueda(quedan)} · ${escribirNumero(reservadas)} ${reservadas === 1 ? 'planeada' : 'planeadas'}`
    : escribirLoQueQueda(quedan)

/** «Cocinada ayer», «Cocinada el lunes, 9 de marzo» */
export function escribirCuandoSeCocino(dia: string, hoy: string): string {
  const nombre = nombreDelDia(dia, hoy)
  return nombre === 'hoy' || nombre === 'ayer' ? `Cocinada ${nombre}` : `Cocinada el ${nombre}`
}

/** Lo que se registra con un toque: una, o lo que quede si es menos. */
export const unaPorcion = ({ quedan }: Pick<Tanda, 'quedan'>) => Math.min(1, quedan)

export function leerPorciones(texto: string, maximo: number): Leido<number> {
  const valor = leerCantidad(texto)
  if (valor === null) return { error: 'Poné cuántas, por ejemplo 1,5.' }
  return valor > maximo ? { error: `Entran hasta ${maximo}.` } : { valor }
}

/** Como `leerPorciones`, pero sin pasarse de lo que queda de esa tanda. */
export function leerPorcionesDe({ quedan }: Pick<Tanda, 'quedan'>, texto: string): Leido<number> {
  const valor = leerCantidad(texto)
  if (valor === null) return { error: 'Poné cuántas, por ejemplo 1,5.' }
  if (valor > quedan + MARGEN) return { error: `No alcanza: ${minuscula(quedan)}.` }
  // «0,33» es el tercio que se muestra: se lleva todo, sin dejar una miga.
  return { valor: Math.abs(valor - quedan) <= MARGEN ? quedan : valor }
}

const minuscula = (quedan: number) => escribirLoQueQueda(quedan).toLowerCase()
