/** Los nutrientes que guarda la app, con los nombres de las columnas. */
export const NUTRIENTES = [
  'kcal',
  'proteinas_g',
  'carbohidratos_g',
  'grasas_g',
  'fibra_g',
  'sodio_mg',
  'calcio_mg',
  'hierro_mg',
] as const
export type Nutriente = (typeof NUTRIENTES)[number]

/** `null` es «no se sabe». Nunca se reemplaza por 0. */
export type Nutrientes = Record<Nutriente, number | null>

export interface Total {
  /** La suma de lo que se conoce. `null` si no se conoce nada. */
  valor: number | null
  /** Faltó el dato de al menos una cosa: lo real es `valor` o más. */
  parcial: boolean
  /** Cuántas cosas no tenían el dato. */
  sinDato: number
}
export type Totales = Record<Nutriente, Total>

/** Los que pueden tener objetivo (columnas de `objetivos`). */
export const NUTRIENTES_CON_OBJETIVO = [
  'kcal',
  'proteinas_g',
  'carbohidratos_g',
  'grasas_g',
  'fibra_g',
] as const
export type NutrienteConObjetivo = (typeof NUTRIENTES_CON_OBJETIVO)[number]

export interface Comparacion {
  objetivo: number
  /** Lo sumado. `null` si no se conoce nada. */
  valor: number | null
  parcial: boolean
  /** `valor - objetivo`: solo el número, con su signo. La interfaz no lo califica. */
  diferencia: number | null
  /** `valor / objetivo`. Puede pasar de 1. */
  proporcion: number | null
}

/** Cuatro decimales, como `registrar_comida`. También limpia el ruido de sumar decimales. */
const redondear = (n: number) => Math.round(n * 10_000) / 10_000

const porNutriente = <T>(calcular: (nutriente: Nutriente) => T) =>
  Object.fromEntries(NUTRIENTES.map((n) => [n, calcular(n)])) as Record<Nutriente, T>

/** Lo que aportan `gramos` de un alimento con valores por 100 g. Es la vista previa: lo que se guarda lo calcula la base. */
export function aporte(por100g: Nutrientes, gramos: number): Nutrientes {
  if (!Number.isFinite(gramos) || gramos < 0) throw new RangeError('Gramos inválidos')
  return porNutriente((n) => {
    const valor = por100g[n]
    return valor === null ? null : redondear((valor * gramos) / 100)
  })
}

/** Suma aportes. Sin ninguno el total es 0 y está completo: no haber cargado nada no es un dato que falte. */
export function sumarAportes(aportes: readonly Nutrientes[]): Totales {
  return porNutriente((n) => {
    const conocidos = aportes.map((a) => a[n]).filter((v) => v !== null)
    const sinDato = aportes.length - conocidos.length
    const nada = conocidos.length === 0 && sinDato > 0
    return {
      valor: nada ? null : redondear(conocidos.reduce((suma, v) => suma + v, 0)),
      parcial: sinDato > 0,
      sinDato,
    }
  })
}

/** Lo sumado al lado de cada meta cargada. `null` donde no hay meta. */
export function compararConObjetivo(
  totales: Totales,
  objetivo: Record<NutrienteConObjetivo, number | null>
): Record<NutrienteConObjetivo, Comparacion | null> {
  const comparar = (n: NutrienteConObjetivo): Comparacion | null => {
    const meta = objetivo[n]
    if (meta === null) return null
    const { valor, parcial } = totales[n]
    return {
      objetivo: meta,
      valor,
      parcial,
      diferencia: valor === null ? null : redondear(valor - meta),
      proporcion: valor === null ? null : valor / meta,
    }
  }
  return Object.fromEntries(NUTRIENTES_CON_OBJETIVO.map((n) => [n, comparar(n)])) as Record<
    NutrienteConObjetivo,
    Comparacion | null
  >
}
