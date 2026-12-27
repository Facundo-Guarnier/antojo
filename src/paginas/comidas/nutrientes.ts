import type { Nutriente } from '@/lib/nutricion'

interface Presentacion {
  etiqueta: string
  unidad: 'kcal' | 'g' | 'mg'
  decimales: number
}

export const PRESENTACION: Record<Nutriente, Presentacion> = {
  kcal: { etiqueta: 'Calorías', unidad: 'kcal', decimales: 0 },
  proteinas_g: { etiqueta: 'Proteínas', unidad: 'g', decimales: 1 },
  carbohidratos_g: { etiqueta: 'Carbohidratos', unidad: 'g', decimales: 1 },
  grasas_g: { etiqueta: 'Grasas', unidad: 'g', decimales: 1 },
  fibra_g: { etiqueta: 'Fibra', unidad: 'g', decimales: 1 },
  sodio_mg: { etiqueta: 'Sodio', unidad: 'mg', decimales: 0 },
  calcio_mg: { etiqueta: 'Calcio', unidad: 'mg', decimales: 0 },
  hierro_mg: { etiqueta: 'Hierro', unidad: 'mg', decimales: 1 },
}

export const etiquetaConUnidad = (n: Nutriente) =>
  `${PRESENTACION[n].etiqueta} (${PRESENTACION[n].unidad})`

/** «130 kcal», «0,4 g». `null` es «sin dato», y lo que se redondearía a 0 sin serlo se dice. */
export function escribirValor(nutriente: Nutriente, valor: number | null): string {
  if (valor === null) return 'sin dato'
  const { unidad, decimales } = PRESENTACION[nutriente]
  const minimo = 10 ** -decimales
  const formato = new Intl.NumberFormat('es-AR', { maximumFractionDigits: decimales })
  if (valor > 0 && valor < minimo / 2) return `menos de ${formato.format(minimo)} ${unidad}`
  return `${formato.format(valor)} ${unidad}`
}
