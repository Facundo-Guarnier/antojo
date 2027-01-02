import { faltaMas, RUBROS, type ItemDeLista, type Rubro } from '@/datos/lista'
import { cantidadDe } from '@/paginas/compras/cantidades'

const ETIQUETA: Record<Rubro, string> = {
  verduleria: 'Verdulería',
  panaderia: 'Panadería',
  almacen: 'Almacén',
  bebidas: 'Bebidas',
  carniceria: 'Carnicería',
  fiambreria: 'Fiambrería',
  lacteos: 'Lácteos',
  congelados: 'Congelados',
  otros: 'Otros',
}

/** En la página, para llevarle el foco. */
export const idDelRenglon = (id: string) => `compra-${id}`

/** Lo del plan por nombre y después lo agregado a mano, en el orden en que se anotó. Nunca cambia al sincronizar. */
function comparar(a: ItemDeLista, b: ItemDeLista): number {
  if (a.origen !== b.origen) return a.origen === 'plan' ? -1 : 1
  const primero =
    a.origen === 'plan'
      ? a.nombre.localeCompare(b.nombre, 'es')
      : Date.parse(a.created_at) - Date.parse(b.created_at)
  return primero || a.id.localeCompare(b.id)
}

export interface Secciones {
  /** Por rubro, en el orden en que se recorre un súper. Incluye lo tachado de lo que hace falta más. */
  porComprar: { rubro: Rubro; etiqueta: string; items: ItemDeLista[] }[]
  tachados: ItemDeLista[]
  quitados: ItemDeLista[]
}

export function separar(items: readonly ItemDeLista[]): Secciones {
  const ordenados = [...items].sort(comparar)
  const enLista = ordenados.filter((i) => !i.quitado)
  const listo = (i: ItemDeLista) => i.tachado_en !== null && !faltaMas(i)
  const faltan = enLista.filter((i) => !listo(i))
  return {
    porComprar: RUBROS.map((rubro) => ({
      rubro,
      etiqueta: ETIQUETA[rubro],
      items: faltan.filter((i) => i.rubro === rubro),
    })).filter(({ items: suyos }) => suyos.length > 0),
    tachados: enLista.filter(listo),
    quitados: ordenados.filter((i) => i.quitado),
  }
}

/** Lo que falta comprar, para mandarlo por mensaje. */
export function comoTexto({ porComprar }: Secciones): string {
  const bloques = porComprar.map(({ etiqueta, items }) => {
    const renglones = items.map((i) => {
      const cantidad = cantidadDe(i)
      return `- ${i.nombre}${cantidad ? `: ${cantidad}` : ''}`
    })
    return [etiqueta, ...renglones].join('\n')
  })
  return ['Lista de compras', ...bloques].join('\n\n')
}
