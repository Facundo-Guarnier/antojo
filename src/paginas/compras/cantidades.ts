import type { ItemDeLista } from '@/datos/lista'

/** El escalón al que se redondea según el tamaño: en el súper nadie pesa 287 g. */
const ESCALONES = [
  [20, 1],
  [100, 5],
  [500, 10],
  [1000, 50],
] as const

/** Para arriba, así no falta. El margen evita que 300,4 pase a 310. */
function redondear(n: number, paso: number): number {
  return Math.max(paso, Math.ceil((n * 0.99) / paso) * paso)
}

const conComa = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',')

/** «300 g», «1,2 kg» */
export function escribirPeso(gramos: number): string {
  const paso = ESCALONES.find(([tope]) => gramos < tope)?.[1]
  const redondo = paso ? redondear(gramos, paso) : gramos
  if (redondo < 1000) return `${redondo} g`
  const kilos = gramos >= 10_000 ? redondear(gramos / 1000, 1) : redondear(gramos / 100, 1) / 10
  return `${conComa(kilos)} kg`
}

/** «unidad mediana» → «unidades medianas». Lo que va entre paréntesis no cambia. */
function enPlural(nombre: string): string {
  const parentesis = nombre.indexOf('(')
  const corte = parentesis === -1 ? nombre.length : parentesis
  const plural = nombre
    .slice(0, corte)
    .replace(/\p{L}+/gu, (palabra) => palabra + (/[aeiouáéíóú]$/i.test(palabra) ? 's' : 'es'))
  return plural + nombre.slice(corte)
}

/** «3 unidades · unos 450 g». `null` si no hay cantidad. */
function calculada({ gramos, unidades, unidad, cocido }: ItemDeLista): string | null {
  if (gramos === null) return null
  const peso = escribirPeso(gramos)
  const partes = [peso.endsWith(' g') ? `unos ${peso}` : peso]
  if (unidades !== null && unidad) {
    const cuantas = redondear(unidades, 1)
    partes.unshift(`${cuantas} ${cuantas === 1 ? unidad : enPlural(unidad)}`)
  }
  if (cocido) partes.push('peso ya cocido')
  return partes.join(' · ')
}

/** La que escribió la persona o, si no, la que sale del plan. */
export const cantidadDe = (item: ItemDeLista): string | null => item.cantidad ?? calculada(item)

export const cantidadDelPlan = calculada

/** «Compraste para 300 g, ahora hacen falta 500 g» */
export const avisoDeQueFalta = ({ gramos, tachado_gramos }: ItemDeLista) =>
  `Compraste para ${escribirPeso(tachado_gramos ?? 0)}, ahora hacen falta ${escribirPeso(gramos ?? 0)}`
