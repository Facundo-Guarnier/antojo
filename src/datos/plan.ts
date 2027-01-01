import { useQuery } from '@tanstack/react-query'
import { useRef } from 'react'
import { claves } from '@/datos/claves'
import { base, exigirAlguna, exigirSinDatos, traerTodo, type Fila } from '@/datos/cliente'
import { COLUMNAS_DE_LA_COMIDA, type Comida } from '@/datos/comidas'
import { nuevoId, useCuenta, useEscritura, useIntentos } from '@/datos/escritura'
import { MOMENTOS, entradaDesdeComida } from '@/datos/registros'
import type { EntradaDeRegistro, Momento, Tamano } from '@/datos/registros'
import { aporte, sumarAportes, type Nutrientes, type Totales } from '@/lib/nutricion'

/** Una comida planeada. Con `comida` es una habitual; sin ella, un nombre a ojo con tamaño y calorías opcionales. */
export type Planeada = Pick<
  Fila<'plan'>,
  'id' | 'dia' | 'comida_id' | 'kcal' | 'evento_id' | 'salteada'
> & {
  /** El de la habitual hoy, o el que se escribió. */
  nombre: string
  momento: Momento
  tamano: Tamano | null
  comida: Comida | null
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
  `id, dia, momento, nombre, comida_id, tamano, kcal, evento_id, salteada, comida:comidas(${COLUMNAS_DE_LA_COMIDA}), registros(id, nombre, comida_id, dia)` as const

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

/** Lo que aportaría lo planeado, con los valores de hoy de cada alimento. Lo salteado no suma. */
export function totalesDelPlan(planeadas: readonly Planeada[]): Totales {
  return sumarAportes(
    planeadas
      .filter((p) => p.registro !== null || !p.salteada)
      .flatMap((p) =>
        p.comida
          ? p.comida.ingredientes.map((i) => aporte(i.alimento, i.gramos))
          : [{ ...SOLO_KCAL, kcal: p.kcal }]
      )
  )
}

// ── Planear ──────────────────────────────────────────────────────────────────

export interface AnotacionDelPlan {
  dia: string
  momento: Momento
  nombre: string
  comida_id?: string | null
  /** Solo si no es una habitual. */
  tamano?: Tamano | null
  kcal?: number | null
  evento_id?: string | null
}

/** La misma comida en otro día u otro momento. No se lleva el evento: es del día de la original. */
export function copiaDe(
  planeada: Planeada,
  { dia, momento = planeada.momento }: { dia: string; momento?: Momento }
): AnotacionDelPlan {
  const { nombre, comida_id, tamano, kcal } = planeada
  return { dia, momento, nombre, comida_id, tamano, kcal }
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
        tamano: a.comida_id ? null : (a.tamano ?? null),
        kcal: a.comida_id ? null : (a.kcal ?? null),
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

const invalida = (c: string) => [claves.plan(c)]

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
  useEscritura(borrarDelPlan, { invalida: (c) => [claves.plan(c), claves.registros(c)] })

/** Lo planeado, listo para registrarlo tal cual. Sin hora: la pone la pantalla. */
export function entradaDesdePlan(planeada: Planeada): EntradaDeRegistro {
  const { id: plan_id, momento, nombre, comida, tamano, kcal } = planeada
  if (comida) return { tipo: 'detallado', ...entradaDesdeComida(comida, momento), plan_id }
  return { tipo: 'estimacion', momento, nombre, tamano, kcal, plan_id }
}
