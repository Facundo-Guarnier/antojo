import { escribirCantidad } from '@/components/alimentos/cantidades'
import { EN_GRAMOS, medir, renglonNuevo, type Renglon } from '@/components/alimentos/renglones'
import type { Alimento } from '@/datos/alimentos'
import type { ItemInterpretado } from '@/datos/ia'

/** Una cosa de las que se escribieron. */
export interface Entendido {
  clave: string
  /** Las palabras de donde salió. `null` si se agregó a mano. */
  fragmento: string | null
  /** `null`: no se encontró el alimento. */
  renglon: Renglon | null
  cantidad: number
  /** El total, si se escribió. */
  gramos: number | null
  /** No se sabe cuánto fue: la cantidad es un supuesto. */
  aRevisar: boolean
}

/** Sin porción dicha, más que esto no son porciones: «200» de leche son mililitros, no vasos. */
const MAXIMO_SUPUESTO = 20
/** El mismo tope que tiene un peso escrito. */
const MAXIMO_DE_GRAMOS = 10_000

type Cuanto = Pick<ItemInterpretado, 'cantidad' | 'gramos'> & { porcion_id?: string | null }

/** El renglón con lo que se escribió. Los valores salen siempre del alimento: de la IA, solo cuál es y cuánto. */
function conCantidad(
  alimento: Alimento,
  clave: string,
  { cantidad, gramos, porcion_id }: Cuanto
): Pick<Entendido, 'renglon' | 'aRevisar'> {
  const nuevo = renglonNuevo(alimento, clave)
  if (gramos !== null) {
    const enGramos = { ...nuevo, medida: EN_GRAMOS, texto: escribirCantidad(gramos) }
    if (medir(enGramos)) return { renglon: enGramos, aRevisar: false }
  }
  const dicha = nuevo.porciones.find((p) => p.porcion_id === porcion_id)
  const medida = dicha?.clave ?? nuevo.medida
  // Sin porciones, «2» no son dos gramos: quedan los de siempre.
  if (medida === EN_GRAMOS) return { renglon: nuevo, aRevisar: true }
  const enPorciones = { ...nuevo, medida, texto: escribirCantidad(cantidad) }
  const medido = medir(enPorciones)
  const creible =
    medido !== null &&
    medido.gramos <= MAXIMO_DE_GRAMOS &&
    (dicha !== undefined || cantidad <= MAXIMO_SUPUESTO)
  return creible ? { renglon: enPorciones, aRevisar: !dicha } : { renglon: nuevo, aRevisar: true }
}

/** Un alimento que ya no está en la lista cuenta como no encontrado. */
export function leerEntendidos(
  items: readonly ItemInterpretado[],
  alimentos: readonly Alimento[],
  nuevaClave: () => string
): Entendido[] {
  const porId = new Map(alimentos.map((a) => [a.id, a]))
  return items.map(({ texto, alimento_id, porcion_id, cantidad, gramos }) => {
    const clave = nuevaClave()
    const alimento = alimento_id === null ? undefined : porId.get(alimento_id)
    return {
      clave,
      fragmento: texto.trim() || null,
      cantidad,
      gramos,
      ...(alimento
        ? conCantidad(alimento, clave, { cantidad, gramos, porcion_id })
        : { renglon: null, aRevisar: false }),
    }
  })
}

export const agregadoAMano = (alimento: Alimento, clave: string): Entendido => ({
  clave,
  fragmento: null,
  renglon: renglonNuevo(alimento, clave),
  cantidad: 1,
  gramos: null,
  aRevisar: false,
})

/** Conserva cuánto fue: lo que quedó en gramos sigue en gramos, y una porción que se llama igual se mantiene. */
export function conOtroAlimento(e: Entendido, alimento: Alimento): Entendido {
  const { renglon } = e
  const medido = renglon && medir(renglon)
  if (!renglon || !medido) {
    return { ...e, ...conCantidad(alimento, e.clave, { cantidad: e.cantidad, gramos: e.gramos }) }
  }
  const supuesto = renglon.medida === EN_GRAMOS && e.aRevisar
  const nombre = renglon.porciones.find((p) => p.clave === renglon.medida)?.nombre
  return {
    ...e,
    ...conCantidad(alimento, e.clave, {
      // Los gramos supuestos no dicen nada: vale la cantidad que se escribió.
      cantidad: supuesto ? e.cantidad : medido.cantidad,
      gramos: renglon.medida === EN_GRAMOS && !supuesto ? medido.gramos : null,
      porcion_id: alimento.porciones.find((p) => p.nombre === nombre)?.id ?? null,
    }),
  }
}
