import { useQuery } from '@tanstack/react-query'
import { useRef } from 'react'
import { claves } from '@/datos/claves'
import { base, exigirAlguna, exigirSinDatos, traerTodo, type Fila } from '@/datos/cliente'
import { COLUMNAS_DE_LA_COMIDA, escalar, parteDe, type Comida } from '@/datos/comidas'
import { nuevoId, useCuenta, useEscritura, useIntentos } from '@/datos/escritura'
import { MOMENTOS, entradaDesdeComida } from '@/datos/registros'
import type { EntradaDeRegistro, Momento, Tamano } from '@/datos/registros'
import { aporte, NUTRIENTES, sumarAportes, type Nutrientes, type Totales } from '@/lib/nutricion'

/** La tanda de la que sale una planeada, con lo que llevó entera. */
export type TandaPlaneada = Pick<Fila<'tandas'>, 'id' | 'nombre' | 'cocinada_el' | 'porciones'> & {
  items: (Pick<
    Fila<'tanda_items'>,
    'alimento_id' | 'nombre' | 'cantidad' | 'porcion_nombre' | 'gramos' | 'orden'
  > &
    Nutrientes)[]
}

/**
 * Una comida planeada. Con `comida` es una habitual o una receta; con `tanda`, además, ya está cocinada. Sin ninguna, un nombre
 * a ojo con tamaño y calorías opcionales.
 */
export type Planeada = Pick<
  Fila<'plan'>,
  'id' | 'dia' | 'comida_id' | 'kcal' | 'evento_id' | 'salteada' | 'porciones' | 'tanda_id'
> & {
  /** El de la habitual hoy, o el que se escribió. */
  nombre: string
  momento: Momento
  tamano: Tamano | null
  comida: Comida | null
  tanda: TandaPlaneada | null
  /** Lo que se comió en su lugar, sea eso u otra cosa. */
  registro: { id: string; nombre: string; comida_id: string | null; dia: string } | null
}

export type EstadoDeLaPlaneada = 'comida' | 'salteada' | 'sin-registrar' | 'planeada'

/** Un día que ya pasó sin respuesta queda «sin registrar»: no suma ni cuenta como salteada. */
export function estadoDe(
  planeada: Pick<Planeada, 'registro' | 'salteada' | 'dia'>,
  hoy: string
): EstadoDeLaPlaneada {
  if (planeada.registro) return 'comida'
  if (planeada.salteada) return 'salteada'
  return planeada.dia < hoy ? 'sin-registrar' : 'planeada'
}

/** Se comió otra cosa en su lugar. */
export function fueOtraCosa({ registro, comida_id, nombre }: Planeada): boolean {
  if (!registro) return false
  return comida_id ? registro.comida_id !== comida_id : registro.nombre !== nombre
}

const COLUMNAS =
  `id, dia, momento, nombre, comida_id, tamano, kcal, evento_id, salteada, porciones, tanda_id, comida:comidas(${COLUMNAS_DE_LA_COMIDA}), tanda:tandas(id, nombre, cocinada_el, porciones, items:tanda_items(alimento_id, nombre, cantidad, porcion_nombre, gramos, orden, kcal, proteinas_g, carbohidratos_g, grasas_g, fibra_g, sodio_mg, calcio_mg, hierro_mg)), registros(id, nombre, comida_id, dia)` as const

type Leida = Omit<Planeada, 'registro'> & { registros: NonNullable<Planeada['registro']>[] }

const leerPlaneada = ({ registros, ...p }: Leida): Planeada => ({
  ...p,
  nombre: p.comida?.nombre ?? p.nombre,
  registro: registros[0] ?? null,
})

/** Una, recién pedida, o `null` si ya no está. */
export async function traerPlaneada(id: string): Promise<Planeada | null> {
  const fila = await exigirSinDatos(
    // Se pide al tocar algo: sin red, los reintentos de supabase-js demorarían 7 segundos el aviso.
    base.from('plan').select(COLUMNAS).eq('id', id).retry(false).maybeSingle()
  )
  return fila && leerPlaneada(fila as unknown as Leida)
}

/** Lo planeado entre dos días, los dos incluidos: por día, por momento y por orden de carga. */
export async function traerPlan(desde: string, hasta: string): Promise<Planeada[]> {
  const filas = await traerTodo((d, h) =>
    base
      .from('plan')
      .select(COLUMNAS)
      .gte('dia', desde)
      .lte('dia', hasta)
      .order('dia')
      .order('created_at')
      .order('id')
      .range(d, h)
  )
  return (filas as unknown as Leida[])
    .map(leerPlaneada)
    .sort(
      (a, b) =>
        a.dia.localeCompare(b.dia) || MOMENTOS.indexOf(a.momento) - MOMENTOS.indexOf(b.momento)
    )
}

export function usePlan(desde: string, hasta = desde) {
  return useQuery({
    queryKey: claves.planEntre(useCuenta(), desde, hasta),
    queryFn: () => traerPlan(desde, hasta),
  })
}

const SOLO_KCAL: Nutrientes = {
  kcal: null,
  proteinas_g: null,
  carbohidratos_g: null,
  grasas_g: null,
  fibra_g: null,
  sodio_mg: null,
  calcio_mg: null,
  hierro_mg: null,
}

/** Lo de una parte de la tanda. */
const parteDelAporte = (item: Nutrientes, parte: number) =>
  Object.fromEntries(
    NUTRIENTES.map((n) => [n, item[n] && Math.round(item[n] * parte * 10_000) / 10_000])
  ) as Nutrientes

function aportesDe({ comida, tanda, porciones, kcal }: Planeada): Nutrientes[] {
  // Lo que se cocinó, aunque después haya cambiado la receta.
  if (tanda) return tanda.items.map((i) => parteDelAporte(i, porciones / tanda.porciones))
  if (!comida) return [{ ...SOLO_KCAL, kcal }]
  const parte = parteDe(comida, porciones)
  return comida.ingredientes.map((i) => aporte(i.alimento, i.gramos * parte))
}

/** Lo que aportaría lo planeado, con los valores de hoy de cada alimento. Lo salteado no suma. */
export function totalesDelPlan(planeadas: readonly Planeada[]): Totales {
  return sumarAportes(
    planeadas.filter((p) => p.registro !== null || !p.salteada).flatMap(aportesDe)
  )
}

// ── Planear ──────────────────────────────────────────────────────────────────

export interface AnotacionDelPlan {
  dia: string
  momento: Momento
  nombre: string
  comida_id?: string | null
  /** Sin él, una. */
  porciones?: number
  /** Ya está cocinada: sale de esa tanda. */
  tanda_id?: string | null
  /** Solo si se escribió a ojo. */
  tamano?: Tamano | null
  kcal?: number | null
  evento_id?: string | null
}

/**
 * La misma comida en otro día u otro momento. No se lleva el evento, que es del día de la original, ni la tanda: puede no
 * alcanzar. Para eso está `conLaTandaSiAlcanza`.
 */
export function copiaDe(
  planeada: Planeada,
  { dia, momento = planeada.momento }: { dia: string; momento?: Momento }
): AnotacionDelPlan {
  const { nombre, comida_id, porciones, tamano, kcal } = planeada
  return { dia, momento, nombre, comida_id, porciones, tamano, kcal }
}

/** Todas o ninguna. Con los mismos `id`, un reintento no duplica. */
export async function planear(
  anotaciones: readonly AnotacionDelPlan[],
  ids: readonly string[]
): Promise<void> {
  if (anotaciones.length === 0) return
  await exigirSinDatos(
    base.from('plan').upsert(
      anotaciones.map((a, i) => ({
        id: ids[i],
        dia: a.dia,
        momento: a.momento,
        nombre: a.nombre,
        comida_id: a.comida_id ?? null,
        porciones: a.porciones ?? 1,
        tanda_id: a.tanda_id ?? null,
        tamano: a.comida_id || a.tanda_id ? null : (a.tamano ?? null),
        kcal: a.comida_id || a.tanda_id ? null : (a.kcal ?? null),
        evento_id: a.evento_id ?? null,
      })),
      { onConflict: 'id', ignoreDuplicates: true }
    )
  )
}

export type CambiosDelPlan = { id: string } & Partial<AnotacionDelPlan> & { salteada?: boolean }

export async function cambiarPlan({ id, ...cambios }: CambiosDelPlan): Promise<void> {
  await exigirAlguna(base.from('plan').update(cambios).eq('id', id).select('id'))
}

export async function borrarDelPlan(id: string): Promise<void> {
  await exigirAlguna(base.from('plan').delete().eq('id', id).select('id'))
}

/** Lo planeado de una tanda cambia cuántas porciones están reservadas. */
const invalida = (c: string) => [claves.plan(c), claves.tandas(c)]

export function usePlanear() {
  const conIntento = useIntentos()
  /** Los `id` de cada intento: son tantos como anotaciones. */
  const ids = useRef(new Map<string, string[]>())
  return useEscritura(
    (anotaciones: readonly AnotacionDelPlan[]) =>
      conIntento(anotaciones, async (intento) => {
        const suyos = ids.current.get(intento.id) ?? anotaciones.map(nuevoId)
        ids.current.set(intento.id, suyos)
        await planear(anotaciones, suyos)
        ids.current.delete(intento.id)
        return suyos
      }),
    { invalida }
  )
}

/** Mover, corregir, saltear o deshacer un salteo. */
export const useCambiarPlan = () => useEscritura(cambiarPlan, { invalida, enSerie: 'plan' })
export const useBorrarDelPlan = () =>
  useEscritura(borrarDelPlan, {
    invalida: (c) => [claves.plan(c), claves.registros(c), claves.tandas(c)],
  })

/** Lo planeado, listo para registrarlo tal cual. Sin hora: la pone la pantalla. */
export function entradaDesdePlan(planeada: Planeada): EntradaDeRegistro {
  const { id: plan_id, momento, nombre, comida, tanda, porciones, tamano, kcal } = planeada
  if (tanda) return { tipo: 'detallado', momento, nombre, tanda_id: tanda.id, porciones, plan_id }
  if (comida) {
    return { tipo: 'detallado', ...entradaDesdeComida(comida, momento, porciones), plan_id }
  }
  return { tipo: 'estimacion', momento, nombre, tamano, kcal, plan_id }
}

/** Una de una tanda que ya no alcanza: lo que llevaba lo cocinado, sin descontar. Si le falta un alimento, la receta de hoy. */
export function entradaSinTanda(planeada: Planeada): EntradaDeRegistro {
  const { id: plan_id, momento, nombre, comida_id, tanda, porciones } = planeada
  const suelta = { ...planeada, tanda: null, tanda_id: null }
  if (!tanda || tanda.items.length === 0) return entradaDesdePlan(suelta)
  const parte = porciones / tanda.porciones
  const items = tanda.items.flatMap(({ alimento_id, gramos, cantidad, porcion_nombre }) =>
    alimento_id === null
      ? []
      : [
          {
            alimento_id,
            gramos: escalar(gramos, parte),
            cantidad: escalar(cantidad, parte),
            porcion_nombre,
          },
        ]
  )
  if (items.length < tanda.items.length) return entradaDesdePlan(suelta)
  return { tipo: 'detallado', momento, nombre, comida_id, items, plan_id }
}
