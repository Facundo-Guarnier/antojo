import { z } from '@/lib/validacion'
import { escribirCantidad } from '@/components/alimentos/cantidades'
import type { Objetivo } from '@/datos/objetivos'
import { formatearFecha, parsearFecha } from '@/lib/fechas'
import { NUTRIENTES_CON_OBJETIVO, type NutrienteConObjetivo } from '@/lib/nutricion'
import { escribirValor, PRESENTACION } from '@/paginas/comidas/nutrientes'
import { mayorQueCero, numeroOpcional } from '@/paginas/comidas/formulario/numeros'

export type BorradorDeObjetivos = Record<'vigente_desde' | NutrienteConObjetivo, string>

export function borradorDeObjetivos(desde: string, valores: Objetivo | null): BorradorDeObjetivos {
  const escritos = NUTRIENTES_CON_OBJETIVO.map((n) => {
    const valor = valores?.[n] ?? null
    return [n, valor === null ? '' : escribirCantidad(valor)]
  })
  return {
    ...(Object.fromEntries(escritos) as Record<NutrienteConObjetivo, string>),
    vigente_desde: desde,
  }
}

/** Los topes de la base. */
const objetivo = (n: NutrienteConObjetivo) => {
  const maximo = n === 'kcal' ? 100_000 : 10_000
  return numeroOpcional(mayorQueCero, (valor) =>
    valor > maximo ? `Es más de lo que se puede guardar (${escribirValor(n, maximo)}).` : null
  )
}

export const ESQUEMA_DE_OBJETIVOS = z.object({
  vigente_desde: z.string().refine((f) => parsearFecha(f) !== null, 'Elegí una fecha.'),
  kcal: objetivo('kcal'),
  proteinas_g: objetivo('proteinas_g'),
  carbohidratos_g: objetivo('carbohidratos_g'),
  grasas_g: objetivo('grasas_g'),
  fibra_g: objetivo('fibra_g'),
})

/** «Calorías 2000 kcal · Fibra 25 g», o que no hay ninguno. */
export function describirObjetivo(o: Objetivo): string {
  const cargados = NUTRIENTES_CON_OBJETIVO.filter((n) => o[n] !== null)
  if (cargados.length === 0) return 'Sin objetivos'
  return cargados.map((n) => `${PRESENTACION[n].etiqueta} ${escribirValor(n, o[n])}`).join(' · ')
}

/** Una columna `date`, para mostrar. */
export function escribirFecha(fecha: string): string {
  const leida = parsearFecha(fecha)
  return leida ? formatearFecha(leida) : fecha
}
