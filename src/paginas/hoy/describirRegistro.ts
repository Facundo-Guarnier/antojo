import { escribirCantidad, escribirGramos, escribirKcal } from '@/components/alimentos/cantidades'
import type { Comida } from '@/datos/comidas'
import type { ItemRegistrado, Registro, Tamano } from '@/datos/registros'
import { sumarAportes } from '@/lib/nutricion'

export const NOMBRE_DEL_TAMANO: Record<Tamano, string> = {
  chica: 'Chica',
  normal: 'Normal',
  grande: 'Grande',
}

function describirItem({ nombre, porcion_nombre, cantidad, gramos }: ItemRegistrado): string {
  if (porcion_nombre) return `${nombre} (${escribirCantidad(cantidad)} × ${porcion_nombre})`
  return gramos === null ? nombre : `${nombre} (${escribirGramos(gramos)})`
}

/** Qué tenía, en una línea. */
export function describirRegistro(registro: Registro): string {
  if (registro.tipo === 'detallado') return registro.items.map(describirItem).join(' · ')
  return registro.tamano
    ? `A ojo · porción ${NOMBRE_DEL_TAMANO[registro.tamano].toLowerCase()}`
    : 'A ojo'
}

export const describirComida = (comida: Comida): string =>
  comida.ingredientes.map((i) => i.alimento.nombre).join(' · ')

/** Las calorías de un registro: «350 kcal», «350 kcal, parcial» o «kcal sin dato». */
export function kcalDelRegistro(registro: Registro): string {
  const { valor, parcial } = sumarAportes(registro.items).kcal
  return valor !== null && parcial ? `${escribirKcal(valor)}, parcial` : escribirKcal(valor)
}

/** «Arroz blanco y Huevo duro»: el nombre que se propone. Lo que sigue a la coma («cocido») no hace falta acá. */
export function nombrePropuesto(alimentos: readonly string[]): string {
  const nombres = [...new Set(alimentos.map((n) => n.split(',')[0].trim()))]
  const visibles = nombres.length > 3 ? nombres.slice(0, 2) : nombres
  const resto = nombres.length - visibles.length
  const partes = resto > 0 ? [...visibles, `${resto} más`] : visibles
  const nombre =
    partes.length > 1 ? `${partes.slice(0, -1).join(', ')} y ${partes.at(-1)}` : (partes[0] ?? '')
  return nombre.slice(0, 120)
}
