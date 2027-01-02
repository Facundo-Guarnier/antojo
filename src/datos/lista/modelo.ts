import { z } from '@/lib/validacion'

export const RUBROS = [
  'verduleria',
  'panaderia',
  'almacen',
  'bebidas',
  'carniceria',
  'fiambreria',
  'lacteos',
  'congelados',
  'otros',
] as const
export type Rubro = (typeof RUBROS)[number]

const esquemaDeItem = z.object({
  id: z.string(),
  origen: z.enum(['plan', 'mano']),
  nombre: z.string(),
  /** Uno que esta versión de la app no conoce va a «Otros». */
  rubro: z.enum(RUBROS).catch('otros'),
  gramos: z.number().nullable(),
  unidades: z.number().nullable(),
  unidad: z.string().nullable(),
  cocido: z.boolean(),
  /** La que escribió la persona: se muestra en lugar de la calculada. */
  cantidad: z.string().nullable(),
  tachado_en: z.string().nullable(),
  tachado_gramos: z.number().nullable(),
  quitado: z.boolean(),
  created_at: z.string(),
})
export type ItemDeLista = z.infer<typeof esquemaDeItem>
export const COLUMNAS_DEL_ITEM =
  'id, origen, nombre, rubro, gramos, unidades, unidad, cocido, cantidad, tachado_en, tachado_gramos, quitado, created_at'

const esquemaDeLista = z.object({ desde: z.string(), hasta: z.string(), armada_en: z.string() })
/** De qué días del plan salió. */
export type Lista = z.infer<typeof esquemaDeLista>

export const esquemaDeCopia = z.object({
  lista: esquemaDeLista.nullable(),
  items: z.array(esquemaDeItem),
  /** Cuántas comidas a ojo quedaron afuera. `null` si se armó en otro dispositivo: la base no lo guarda. */
  aOjo: z.number().nullable(),
})
export type Copia = z.infer<typeof esquemaDeCopia>

/**
 * Lo que se puede hacer sin conexión. Cada uno dice cómo tiene que quedar el ítem, no qué cambiarle: mandarlo dos veces da lo
 * mismo, y si el ítem ya no está no hace nada.
 */
export const esquemaDeCambio = z.discriminatedUnion('tipo', [
  z.object({
    tipo: z.literal('tachar'),
    item: z.string(),
    en: z.string(),
    gramos: z.number().nullable(),
  }),
  z.object({ tipo: z.literal('destachar'), item: z.string() }),
  /** El ítem entero: también sirve para deshacer que se haya borrado. */
  z.object({ tipo: z.literal('agregar'), item: z.string(), fila: esquemaDeItem }),
  z.object({ tipo: z.literal('corregir'), item: z.string(), cantidad: z.string().nullable() }),
  /** Uno del plan: queda marcado, para que rearmar la lista no lo traiga. */
  z.object({ tipo: z.literal('quitar'), item: z.string() }),
  z.object({ tipo: z.literal('traer'), item: z.string() }),
  /** Uno agregado a mano. */
  z.object({ tipo: z.literal('borrar'), item: z.string() }),
])
export type Cambio = z.infer<typeof esquemaDeCambio>

/** Cómo queda el ítem con ese cambio. */
function cambiar(item: ItemDeLista, cambio: Cambio): ItemDeLista {
  switch (cambio.tipo) {
    case 'tachar':
      return { ...item, tachado_en: cambio.en, tachado_gramos: cambio.gramos }
    case 'destachar':
      return { ...item, tachado_en: null, tachado_gramos: null }
    case 'corregir':
      return { ...item, cantidad: cambio.cantidad }
    case 'quitar':
      return { ...item, quitado: true }
    case 'traer':
      return { ...item, quitado: false }
    default:
      return item
  }
}

/** La lista con ese cambio hecho: es lo mismo que le hace a la base. */
export function aplicar(items: readonly ItemDeLista[], cambio: Cambio): ItemDeLista[] {
  if (cambio.tipo === 'borrar') return items.filter((i) => i.id !== cambio.item)
  if (cambio.tipo === 'agregar') {
    return items.some((i) => i.id === cambio.item) ? [...items] : [...items, cambio.fila]
  }
  return items.map((i) => (i.id === cambio.item ? cambiar(i, cambio) : i))
}
