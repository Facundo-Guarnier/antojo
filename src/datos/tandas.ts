import { useQuery } from '@tanstack/react-query'
import { claves } from '@/datos/claves'
import {
  base,
  errorPropio,
  exigir,
  exigirAlguna,
  exigirSinDatos,
  traerTodo,
  type Fila,
} from '@/datos/cliente'
import { useCuenta, useEscritura, useIntentos } from '@/datos/escritura'
import { copiaDe, type AnotacionDelPlan, type Planeada } from '@/datos/plan'
import { invalidaLoRegistrado } from '@/datos/registros'
import { diaDeHoy } from '@/lib/dia'

/** Lo que se cocinó de una vez y todavía tiene porciones. */
export type Tanda = Pick<
  Fila<'tandas'>,
  'id' | 'comida_id' | 'nombre' | 'cocinada_el' | 'porciones' | 'descartadas'
> & {
  /** Lo que salió, menos lo descartado y lo registrado. */
  quedan: number
  /** Lo planeado de hoy en adelante que sale de acá. Se muestra aparte: no impide registrar. */
  reservadas: number
}

export type TandaLeida = Omit<Tanda, 'quedan' | 'reservadas'> & {
  registros: { tanda_porciones: number | null }[]
  plan: { dia: string; porciones: number; salteada: boolean; registros: { id: string }[] }[]
}

/** El margen de la base: tres veces un tercio tiene que dar una porción entera. */
export const MARGEN = 0.01

const sumar = (numeros: number[]) =>
  Math.round(numeros.reduce((suma, n) => suma + n, 0) * 10_000) / 10_000

export function contarPorciones({ registros, plan, ...tanda }: TandaLeida, hoy: string): Tanda {
  const comidas = registros.map((r) => -(r.tanda_porciones ?? 0))
  const pendientes = plan.filter((p) => p.dia >= hoy && !p.salteada && p.registros.length === 0)
  return {
    ...tanda,
    quedan: Math.max(0, sumar([tanda.porciones, -tanda.descartadas, ...comidas])),
    reservadas: sumar(pendientes.map((p) => p.porciones)),
  }
}

/** Las que tienen porciones, primero la más vieja: es la que conviene comer antes. */
export async function traerTandas(hoy = diaDeHoy()): Promise<Tanda[]> {
  const filas = await traerTodo((desde, hasta) =>
    base
      .from('tandas')
      .select(
        'id, comida_id, nombre, cocinada_el, porciones, descartadas, registros(tanda_porciones), plan(dia, porciones, salteada, registros(id))'
      )
      .order('cocinada_el')
      .order('created_at')
      .order('id')
      .range(desde, hasta)
  )
  return (filas as TandaLeida[])
    .map((t) => contarPorciones(t, hoy))
    .filter((t) => t.quedan > MARGEN)
}

export function useTandas() {
  return useQuery({ queryKey: claves.tandas(useCuenta()), queryFn: () => traerTandas() })
}

/**
 * Le deja la tanda a cada anotación mientras alcance lo que no está reservado, en orden. A las demás se la saca: quedan como la
 * receta, y se compran.
 */
export function conLaTandaSiAlcanza(
  anotaciones: readonly AnotacionDelPlan[],
  tandas: readonly Tanda[]
): AnotacionDelPlan[] {
  const libres = new Map(tandas.map((t) => [t.id, t.quedan - t.reservadas]))
  return anotaciones.map((a) => {
    if (!a.tanda_id) return a
    const hay = libres.get(a.tanda_id) ?? 0
    const lleva = a.porciones ?? 1
    if (lleva > hay + MARGEN) return { ...a, tanda_id: null }
    libres.set(a.tanda_id, hay - lleva)
    return a
  })
}

/** Copias de lo planeado en otros días. Siguen saliendo de su tanda solo si alcanza lo que hay ahora. */
export async function copiarAlPlan(
  copias: readonly { planeada: Planeada; dia: string }[]
): Promise<AnotacionDelPlan[]> {
  const anotaciones = copias.map(({ planeada, dia }) => {
    const copia = copiaDe(planeada, { dia })
    return planeada.tanda_id ? { ...copia, tanda_id: planeada.tanda_id } : copia
  })
  if (!anotaciones.some((a) => a.tanda_id)) return anotaciones
  return conLaTandaSiAlcanza(anotaciones, await traerTandas())
}

// ── Cocinar, ajustar y borrar ────────────────────────────────────────────────

export interface LoCocinado {
  comida_id: string
  /** `'YYYY-MM-DD'` */
  cocinada_el: string
  /** Cuántas veces la receta. */
  veces: number
  /** Cuántas salieron. */
  porciones: number
  /** Las planeadas del mismo plato que salen de esta tanda. */
  plan_ids: string[]
}

export interface Cocinada {
  id: string
  /** Cuántas planeadas quedaron atadas. */
  planeadas: number
}

/** Con el mismo `id`, un reintento no cocina dos veces. */
export async function cocinar({ id, ...p }: LoCocinado & { id: string }): Promise<Cocinada> {
  const respuesta = await exigir(base.rpc('cocinar', { p: { id, ...p } }))
  const leida = respuesta as Partial<Cocinada>
  if (typeof leida.id !== 'string' || typeof leida.planeadas !== 'number') {
    throw errorPropio('respuesta_invalida')
  }
  return { id: leida.id, planeadas: leida.planeadas }
}

export interface AjusteDeTanda {
  id: string
  /** Cuántas salieron en total. */
  porciones?: number
  /** Cuántas comió otra persona o se tiraron, en total. */
  descartadas?: number
  /** Los totales que se estaban viendo. */
  previa: Pick<Tanda, 'porciones' | 'descartadas'>
}

/** Solo si sigue como se la veía: si no, pisaría lo que descontó otro teléfono. */
export async function ajustarTanda({ id, previa, ...cambios }: AjusteDeTanda): Promise<void> {
  const cambiadas = await exigir(
    base
      .from('tandas')
      .update(cambios)
      .eq('id', id)
      .eq('porciones', previa.porciones)
      .eq('descartadas', previa.descartadas)
      .select('id')
  )
  if (cambiadas.length > 0) return
  const actual = await exigirSinDatos(
    base.from('tandas').select('porciones, descartadas').eq('id', id).maybeSingle()
  )
  if (!actual) throw errorPropio('no_existe', 404)
  // Un reintento de algo que ya había llegado.
  const pedida = { ...previa, ...cambios }
  if (actual.porciones === pedida.porciones && actual.descartadas === pedida.descartadas) return
  throw errorPropio('tanda_cambiada', 409)
}

/** Lo registrado con ella queda. Lo planeado vuelve a salir de la receta. */
export async function borrarTanda(id: string): Promise<void> {
  await exigirAlguna(base.from('tandas').delete().eq('id', id).select('id'))
}

const invalida = (c: string) => [claves.tandas(c), claves.plan(c)]

export function useCocinar() {
  const conIntento = useIntentos()
  return useEscritura(
    (cocinado: LoCocinado) => conIntento(cocinado, ({ id }) => cocinar({ ...cocinado, id })),
    { invalida }
  )
}

/** Cambia los totales, no suma: repetirlo no descuenta dos veces. */
export const useAjustarTanda = () => useEscritura(ajustarTanda, { invalida, enSerie: 'tandas' })
/** Lo registrado guarda de qué tanda salió: también queda viejo. */
export const useBorrarTanda = () => useEscritura(borrarTanda, { invalida: invalidaLoRegistrado })
