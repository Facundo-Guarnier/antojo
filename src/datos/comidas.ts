import { useQuery } from '@tanstack/react-query'
import { COLUMNAS_DEL_ALIMENTO, type Alimento, type Porcion } from '@/datos/alimentos'
import { claves } from '@/datos/claves'
import { base, exigir, exigirAlguna, traerTodo, type Fila } from '@/datos/cliente'
import { useCuenta, useEscritura, useIntentos } from '@/datos/escritura'
import type { PARA_EDITAR } from '@/datos/paraEditar'
import type { Momento } from '@/datos/registros'
import { aporte, NUTRIENTES, sumarAportes, type Totales } from '@/lib/nutricion'

export type Ingrediente = Pick<
  Fila<'ingredientes'>,
  'id' | 'alimento_id' | 'porcion_id' | 'cantidad' | 'gramos' | 'orden'
> & {
  alimento: Omit<Alimento, 'porciones'>
  porcion: Pick<Porcion, 'nombre' | 'gramos'> | null
}

/** Habitual o receta. Con `rinde` es una receta: sus ingredientes son los de todas las porciones. */
export type Comida = Pick<
  Fila<'comidas'>,
  'id' | 'nombre' | 'favorita' | 'archivada_en' | 'rinde' | 'preparacion'
> & {
  momento: Momento | null
  ingredientes: Ingrediente[]
}

export const COLUMNAS_DE_LA_COMIDA =
  `id, nombre, favorita, archivada_en, rinde, preparacion, momento, ingredientes(id, alimento_id, porcion_id, cantidad, gramos, orden, alimento:alimentos!ingredientes_alimento_id_fkey(${COLUMNAS_DEL_ALIMENTO}), porcion:porciones(nombre, gramos))` as const

async function leerComidas(archivadas: boolean): Promise<Comida[]> {
  const filas = await traerTodo((desde, hasta) =>
    base
      .from('comidas')
      .select(COLUMNAS_DE_LA_COMIDA)
      .filter('archivada_en', archivadas ? 'not.is' : 'is', null)
      .order('favorita', { ascending: false })
      .order('nombre')
      .order('id')
      .order('orden', { referencedTable: 'ingredientes' })
      .range(desde, hasta)
  )
  return filas as unknown as Comida[]
}

/** Las que no están archivadas: primero las favoritas, después por nombre. */
export const traerComidas = () => leerComidas(false)
export const traerComidasArchivadas = () => leerComidas(true)

export const esReceta = ({ rinde }: Pick<Comida, 'rinde'>): boolean => rinde !== null

/** Cuatro decimales, como la base. Nunca 0: la base no lo acepta, y una pizca en cien porciones se redondearía a eso. */
export const escalar = (n: number, factor: number): number =>
  Math.max(0.0001, Math.round(n * factor * 10_000) / 10_000)

/** Qué parte de los ingredientes son esas porciones. */
export const parteDe = ({ rinde }: Pick<Comida, 'rinde'>, porciones: number): number =>
  porciones / (rinde ?? 1)

/** El total de todos los ingredientes, llevado a una de las porciones que salen. */
export function porPorcion(totales: Totales, rinde: number | null): Totales {
  if (rinde === null) return totales
  const de = Object.fromEntries(
    NUTRIENTES.map((n) => {
      const { valor, ...resto } = totales[n]
      return [n, { ...resto, valor: valor && Math.round((valor / rinde) * 10_000) / 10_000 }]
    })
  )
  return de as Totales
}

/** Lo que aporta UNA porción, con los valores de hoy de cada alimento. */
export function totalesDeComida({ ingredientes, rinde }: Comida): Totales {
  return porPorcion(sumarAportes(ingredientes.map((i) => aporte(i.alimento, i.gramos))), rinde)
}

export function useComidas(opciones?: typeof PARA_EDITAR) {
  return useQuery({ queryKey: claves.comidas(useCuenta()), queryFn: traerComidas, ...opciones })
}

/** Las que se archivaron, para recuperarlas o borrarlas. */
export function useComidasArchivadas() {
  return useQuery({
    queryKey: claves.comidasArchivadas(useCuenta()),
    queryFn: traerComidasArchivadas,
  })
}

export interface ComidaAGuardar {
  /** El de la comida que se edita. Sin él, es nueva. */
  id?: string
  nombre: string
  momento: Momento | null
  favorita: boolean
  /** Cuántas porciones salen: con valor es una receta, `null` una habitual. Sin él, queda como estaba. */
  rinde?: number | null
  /** Sin él, queda como estaba. */
  preparacion?: string | null
  /** La lista entera, en orden. `gramos` es el total del ingrediente, para todas las porciones. */
  ingredientes: {
    alimento_id: string
    gramos: number
    cantidad?: number
    porcion_id?: string | null
  }[]
}

/** Crea o reemplaza una comida con todos sus ingredientes, de una vez. Devuelve su id. */
export function guardarComida(comida: ComidaAGuardar & { id: string }): Promise<string> {
  const { id, nombre, momento, favorita, rinde, preparacion } = comida
  const ingredientes = comida.ingredientes.map((i) => ({
    alimento_id: i.alimento_id,
    gramos: i.gramos,
    cantidad: i.cantidad ?? 1,
    porcion_id: i.porcion_id ?? null,
  }))
  const p = {
    id,
    nombre,
    momento,
    favorita,
    ingredientes,
    ...(rinde === undefined ? {} : { rinde }),
    ...(preparacion === undefined ? {} : { preparacion }),
  }
  return exigir(base.rpc('guardar_comida', { p }))
}

export async function marcarFavorita(entrada: { id: string; favorita: boolean }): Promise<void> {
  const { id, favorita } = entrada
  await exigirAlguna(base.from('comidas').update({ favorita }).eq('id', id).select('id'))
}

export async function archivarComida(entrada: { id: string; archivada: boolean }): Promise<void> {
  await exigirAlguna(
    base
      .from('comidas')
      .update({ archivada_en: entrada.archivada ? new Date().toISOString() : null })
      .eq('id', entrada.id)
      .select('id')
  )
}

export async function borrarComida(id: string): Promise<void> {
  await exigirAlguna(base.from('comidas').delete().eq('id', id).select('id'))
}

/** Lo planeado muestra el nombre y los valores de su comida. */
const invalida = (c: string) => [claves.comidas(c), claves.plan(c)]

export function useGuardarComida() {
  const conIntento = useIntentos()
  return useEscritura(
    (comida: ComidaAGuardar) =>
      conIntento(comida, (intento) => guardarComida({ ...comida, id: comida.id ?? intento.id })),
    { invalida }
  )
}
export const useMarcarFavorita = () =>
  useEscritura(marcarFavorita, { invalida, enSerie: 'favoritas' })
export const useArchivarComida = () => useEscritura(archivarComida, { invalida })
/** Lo ya registrado con ella queda. */
export const useBorrarComida = () =>
  useEscritura(borrarComida, {
    invalida: (c) => [
      claves.comidas(c),
      claves.registros(c),
      claves.recientes(c),
      claves.plan(c),
      claves.tandas(c),
    ],
  })
