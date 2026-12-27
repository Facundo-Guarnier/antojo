/** Cuatro decimales, como la base. También limpia el ruido de multiplicar decimales. */
export const redondear = (n: number) => Math.round(n * 10_000) / 10_000

/**
 * Lee una cantidad escrita a mano. `null` si no es un número mayor que cero. El punto vale como coma (hay teclados que no
 * la traen), pero con tres cifras detrás no: «1.500» puede ser mil quinientos o uno y medio, y no se adivina.
 */
export function leerCantidad(texto: string): number | null {
  const limpio = texto.trim()
  if (!/^(\d{1,6}(,\d{0,4}|\.\d{0,2})?|[.,]\d{1,2})$/.test(limpio)) return null
  const numero = Number(limpio.replace(',', '.'))
  return numero > 0 ? numero : null
}

export const escribirCantidad = (n: number) => String(redondear(n)).replace('.', ',')

export const escribirGramos = (n: number) => `${escribirCantidad(Math.round(n * 10) / 10)} g`

/** `null` es «sin dato», nunca 0. */
export function escribirKcal(kcal: number | null): string {
  if (kcal === null) return 'kcal sin dato'
  if (kcal > 0 && kcal < 1) return 'menos de 1 kcal'
  return `${Math.round(kcal)} kcal`
}

/** El múltiplo de `paso` que sigue en ese sentido. `null` si para abajo no queda ninguno mayor que cero. */
export function siguientePaso(actual: number, paso: number, sentido: 1 | -1): number | null {
  const pasos = redondear(actual / paso)
  const siguiente = sentido === 1 ? Math.floor(pasos) + 1 : Math.ceil(pasos) - 1
  return siguiente > 0 ? redondear(siguiente * paso) : null
}
