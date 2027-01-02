import { useQuery } from '@tanstack/react-query'
import { useCallback, useRef } from 'react'
import { normalizar } from '@/datos/alimentos'
import { claves } from '@/datos/claves'
import {
  base,
  ErrorDeDatos,
  errorPropio,
  exigir,
  exigirAlguna,
  traerTodo,
  type Fila,
} from '@/datos/cliente'
import { escalar, parteDe, type Comida } from '@/datos/comidas'
import { useCuenta, useEscritura, useIntentos, type Intento } from '@/datos/escritura'
import { zonaDelDispositivo } from '@/lib/dia'
import { parsearInstante } from '@/lib/fechas'
import { sumarAportes, type Nutrientes, type Totales } from '@/lib/nutricion'

export const MOMENTOS = ['desayuno', 'almuerzo', 'merienda', 'cena', 'colacion'] as const
export type Momento = (typeof MOMENTOS)[number]
export type Tamano = 'chica' | 'normal' | 'grande'

/** Copia de lo que aportó al registrarlo: ya multiplicado por los gramos. */
export type ItemRegistrado = Pick<
  Fila<'registro_items'>,
  'id' | 'alimento_id' | 'nombre' | 'cantidad' | 'porcion_nombre' | 'gramos' | 'orden'
> &
  Nutrientes

export type Registro = Pick<
  Fila<'registros'>,
  'id' | 'comido_en' | 'zona' | 'dia' | 'nombre' | 'comida_id' | 'tanda_id' | 'tanda_porciones'
> & {
  momento: Momento
  tipo: 'detallado' | 'estimacion'
  tamano: Tamano | null
  items: ItemRegistrado[]
}

const COLUMNAS =
  'id, comido_en, zona, dia, nombre, comida_id, tanda_id, tanda_porciones, momento, tipo, tamano, items:registro_items(id, alimento_id, nombre, cantidad, porcion_nombre, gramos, orden, kcal, proteinas_g, carbohidratos_g, grasas_g, fibra_g, sodio_mg, calcio_mg, hierro_mg)'

// ── Leer ─────────────────────────────────────────────────────────────────────

export async function traerRegistrosDelDia(dia: string): Promise<Registro[]> {
  const filas = await traerTodo((desde, hasta) =>
    base
      .from('registros')
      .select(COLUMNAS)
      .eq('dia', dia)
      .order('comido_en')
      .order('id')
      .order('orden', { referencedTable: 'items' })
      .range(desde, hasta)
  )
  return filas as Registro[]
}

export function totalesDe(registros: readonly Registro[]): Totales {
  return sumarAportes(registros.flatMap((r) => r.items))
}

/** Lo comido en un día lógico, por hora. */
export function useRegistrosDelDia(dia: string) {
  return useQuery({
    queryKey: claves.registrosDelDia(useCuenta(), dia),
    queryFn: () => traerRegistrosDelDia(dia),
  })
}

/** Los totales del mismo día. Comparte el pedido con `useRegistrosDelDia`. */
export function useTotalesDelDia(dia: string) {
  return useQuery({
    queryKey: claves.registrosDelDia(useCuenta(), dia),
    queryFn: () => traerRegistrosDelDia(dia),
    select: totalesDe,
  })
}

/** Falso si se borró un alimento que tenía: no hay de dónde calcularlo otra vez. */
export function sePuedeRepetir(registro: Registro): boolean {
  return registro.tipo === 'estimacion' || registro.items.every((i) => i.alimento_id !== null)
}

/** El último de cada comida distinta: mismo nombre y mismos alimentos, aunque cambien los gramos. */
export function sinRepetidos(registros: readonly Registro[], limite: number): Registro[] {
  const vistos = new Map<string, Registro>()
  for (const r of registros) {
    if (!sePuedeRepetir(r)) continue
    const alimentos = r.items.map((i) => i.alimento_id).sort()
    const clave = JSON.stringify([r.tipo, normalizar(r.nombre), alimentos])
    if (!vistos.has(clave)) vistos.set(clave, r)
  }
  return [...vistos.values()].slice(0, limite)
}

/** De cuántos registros salen los recientes: alcanza para más de tres meses de un momento. */
const REGISTROS_A_MIRAR = 100

export async function traerRecientes(momento: Momento): Promise<Registro[]> {
  const filas = await exigir(
    base
      .from('registros')
      .select(COLUMNAS)
      .eq('momento', momento)
      .order('comido_en', { ascending: false })
      .order('id')
      .order('orden', { referencedTable: 'items' })
      .limit(REGISTROS_A_MIRAR)
  )
  return filas as Registro[]
}

/** Lo último que se comió en ese momento, sin repetir. Se vuelve a registrar con `useRepetirRegistro`. */
export function useRecientes(momento: Momento, limite = 8) {
  return useQuery({
    queryKey: claves.recientesDe(useCuenta(), momento),
    queryFn: () => traerRecientes(momento),
    select: useCallback((registros: Registro[]) => sinRepetidos(registros, limite), [limite]),
  })
}

// ── Registrar ────────────────────────────────────────────────────────────────

interface Cuando {
  /** Instante ISO con zona. Sin él, el momento en que se tocó «registrar». */
  comido_en?: string
  /** Zona IANA. Sin ella, la del dispositivo. */
  zona?: string
  /** La comida planeada que se resuelve con este registro. Si ya tenía uno, vale ese y no se carga otro. */
  plan_id?: string | null
}

export interface ItemARegistrar {
  alimento_id: string
  /** El total de lo comido, no lo que pesa una porción. */
  gramos: number
  /** Cuántas porciones. Es para mostrar: no multiplica los gramos. */
  cantidad?: number
  porcion_nombre?: string | null
}

export interface ComidaARegistrar extends Cuando {
  momento: Momento
  nombre: string
  /** La comida habitual de la que salió. */
  comida_id?: string | null
  tanda_id?: undefined
  items: ItemARegistrar[]
}

/** Porciones de algo ya cocinado. Los ítems los pone la base, con lo que llevó la tanda. */
export interface PorcionARegistrar extends Cuando {
  momento: Momento
  nombre: string
  tanda_id: string
  porciones: number
}

export interface EstimacionARegistrar extends Cuando {
  momento: Momento
  nombre: string
  tamano?: Tamano | null
  /** Sin dato, vacío: el total del día queda parcial. */
  kcal?: number | null
}

export type EntradaDeRegistro =
  | ({ tipo: 'detallado' } & ComidaARegistrar)
  | ({ tipo: 'detallado' } & PorcionARegistrar)
  | ({ tipo: 'estimacion' } & EstimacionARegistrar)

export interface Registrado {
  id: string
  /** El día lógico que calculó la base. */
  dia: string
  /** Ya estaba guardado: era un reintento. */
  repetido: boolean
}

function leerRegistrado(respuesta: unknown): Registrado {
  const { id, dia, repetido } = respuesta as Partial<Registrado>
  if (typeof id !== 'string' || typeof dia !== 'string' || typeof repetido !== 'boolean') {
    throw errorPropio('respuesta_invalida')
  }
  return { id, dia, repetido }
}

/** Lo que reciben `registrar_comida` y `reemplazar_registro`. */
function armarPedido(entrada: EntradaDeRegistro, intento: Intento) {
  const { tipo, momento, nombre } = entrada
  if (entrada.comido_en !== undefined && !parsearInstante(entrada.comido_en)) {
    throw errorPropio('dato_invalido')
  }
  const comun = {
    id: intento.id,
    comido_en: entrada.comido_en ?? intento.en.toISOString(),
    zona: entrada.zona ?? zonaDelDispositivo(),
    momento,
    nombre,
    tipo,
    // En una corrección no hace falta: la base conserva el que tenía.
    ...(entrada.plan_id ? { plan_id: entrada.plan_id } : {}),
  }
  if (entrada.tipo === 'estimacion') {
    return { ...comun, tamano: entrada.tamano ?? null, kcal: entrada.kcal ?? null }
  }
  if (entrada.tanda_id !== undefined) {
    return { ...comun, tanda_id: entrada.tanda_id, porciones: entrada.porciones }
  }
  return {
    ...comun,
    comida_id: entrada.comida_id ?? null,
    // La base rechaza una receta sin esto: una app abierta de antes la mandaba entera.
    por_porcion: true,
    items: entrada.items.map((i) => ({
      alimento_id: i.alimento_id,
      gramos: i.gramos,
      cantidad: i.cantidad ?? 1,
      porcion_nombre: i.porcion_nombre ?? null,
    })),
  }
}

export async function registrar(entrada: EntradaDeRegistro, intento: Intento): Promise<Registrado> {
  const p = armarPedido(entrada, intento)
  return leerRegistrado(await exigir(base.rpc('registrar_comida', { p })))
}

/** Lo mismo, con los valores de hoy de cada alimento. Sin hora: es la de ahora. No descuenta de ninguna tanda. */
export function entradaDesdeRegistro(
  registro: Registro
): Exclude<EntradaDeRegistro, PorcionARegistrar> {
  const { momento, nombre } = registro
  if (registro.tipo === 'estimacion') {
    const kcal = registro.items[0]?.kcal ?? null
    return { tipo: 'estimacion', momento, nombre, tamano: registro.tamano, kcal }
  }
  const items = registro.items.map((i): ItemARegistrar => {
    if (i.alimento_id === null || i.gramos === null) throw errorPropio('alimento_no_disponible')
    return {
      alimento_id: i.alimento_id,
      gramos: i.gramos,
      cantidad: i.cantidad,
      porcion_nombre: i.porcion_nombre,
    }
  })
  return { tipo: 'detallado', momento, nombre, comida_id: registro.comida_id, items }
}

/** Una habitual o una receta, lista para `useRegistrarComida`. */
export function entradaDesdeComida(
  comida: Comida,
  momento: Momento,
  porciones = 1
): ComidaARegistrar {
  const parte = parteDe(comida, porciones)
  return {
    momento,
    nombre: comida.nombre,
    comida_id: comida.id,
    items: comida.ingredientes.map((i) => ({
      alimento_id: i.alimento_id,
      gramos: escalar(i.gramos, parte),
      cantidad: escalar(i.cantidad, parte),
      porcion_nombre: i.porcion?.nombre ?? null,
    })),
  }
}

/** Si es por falta de porciones o porque la tanda ya no está: se puede registrar igual, sin descontar. */
export const sinTandaQueAlcance = (error: unknown): boolean =>
  error instanceof ErrorDeDatos &&
  (error.motivo === 'sin_porciones' || error.motivo === 'tanda_no_disponible')

/** De nuevo lo mismo. Lo que salió de una tanda descuenta de ella mientras quede; después se registra suelto. */
export async function registrarDeNuevo(
  registro: Registro,
  cambios: Cuando & { momento?: Momento },
  intento: Intento
): Promise<Registrado> {
  const { nombre, tanda_id, tanda_porciones } = registro
  const momento = cambios.momento ?? registro.momento
  if (tanda_id && tanda_porciones) {
    const deLaTanda = { tipo: 'detallado', nombre, tanda_id, porciones: tanda_porciones } as const
    try {
      return await registrar({ ...deLaTanda, ...cambios, momento }, intento)
    } catch (error) {
      if (!sinTandaQueAlcance(error)) throw error
    }
  }
  return registrar({ ...entradaDesdeRegistro(registro), ...cambios, momento }, intento)
}

/** Lo que queda viejo al registrar, corregir o borrar. Lo de una tanda cambia cuántas porciones quedan. */
export const invalidaLoRegistrado = (c: string) => [
  claves.registros(c),
  claves.recientes(c),
  claves.plan(c),
  claves.tandas(c),
]
const invalida = invalidaLoRegistrado

export function useRegistrarComida() {
  const conIntento = useIntentos()
  return useEscritura(
    (comida: ComidaARegistrar | PorcionARegistrar) =>
      conIntento(comida, (intento) => registrar({ ...comida, tipo: 'detallado' }, intento)),
    { invalida }
  )
}

/** Comida de afuera: nombre, tamaño y calorías si se saben. */
export function useRegistrarEstimacion() {
  const conIntento = useIntentos()
  return useEscritura(
    (estimacion: EstimacionARegistrar) =>
      conIntento(estimacion, (intento) =>
        registrar({ ...estimacion, tipo: 'estimacion' }, intento)
      ),
    { invalida }
  )
}

export interface Repeticion extends Cuando {
  registro: Registro
  /** Sin él, el mismo del registro. */
  momento?: Momento
  /**
   * De quien sabe cuándo es un reintento y cuándo otra comida. Sin él decide el contenido, y vale para una hoja: se abre,
   * se registra y se va.
   */
  intento?: Intento
}

/** Registra de nuevo lo mismo, ahora. Los nutrientes se calculan con los valores de hoy del alimento. */
export function useRepetirRegistro() {
  const conIntento = useIntentos()
  return useEscritura(
    async ({ registro, momento, comido_en, zona, plan_id, intento: propio }: Repeticion) => {
      const escribir = (intento: Intento) =>
        registrarDeNuevo(registro, { momento, comido_en, zona, plan_id }, intento)
      if (propio) return escribir(propio)
      return conIntento([registro.id, momento, comido_en, zona, plan_id], escribir)
    },
    { invalida }
  )
}

// ── Corregir y borrar ────────────────────────────────────────────────────────

export interface CambiosDeRegistro {
  id: string
  nombre?: string
  momento?: Momento
  comido_en?: string
  zona?: string
  tamano?: Tamano | null
}

/**
 * Cambia los datos sueltos sin tocar los ítems: la copia de los nutrientes queda como estaba. El nombre de una estimación
 * no va por acá: también está en su ítem, que no se edita. Se reemplaza.
 */
export async function cambiarRegistro({ id, ...cambios }: CambiosDeRegistro): Promise<void> {
  const { nombre, momento, comido_en, zona, tamano } = cambios
  if (comido_en !== undefined && !parsearInstante(comido_en)) throw errorPropio('dato_invalido')
  await exigirAlguna(
    base
      .from('registros')
      .update({ nombre, momento, comido_en, zona, tamano })
      .eq('id', id)
      .select('id')
  )
}

export async function borrarRegistro(id: string): Promise<void> {
  await exigirAlguna(base.from('registros').delete().eq('id', id).select('id'))
}

/**
 * Cambia uno por otro, todo o nada. `viejos` son el original y los de intentos anteriores que quizás se guardaron. Si no
 * está ninguno, tira `no_existe`: se borró o se corrigió desde otro lado.
 */
export async function reemplazarRegistro(
  viejos: string[],
  entrada: EntradaDeRegistro,
  intento: Intento
): Promise<Registrado> {
  const p = armarPedido(entrada, intento)
  return leerRegistrado(await exigir(base.rpc('reemplazar_registro', { p_viejos: viejos, p })))
}

/** Para nombre, momento, hora o tamaño. Si cambian los ítems, las calorías o el nombre de una estimación, `useReemplazarRegistro`. */
export const useCambiarRegistro = () => useEscritura(cambiarRegistro, { invalida })

/** Cambia lo comido: un ítem guardado no se edita, así que otro registro, con otro `id`, toma su lugar. */
export function useReemplazarRegistro() {
  const conIntento = useIntentos()
  /** Por registro, los `id` que se mandaron sin saber si se guardaron. */
  const mandados = useRef(new Map<string, Set<string>>())
  return useEscritura(
    ({ registro, entrada }: { registro: Registro; entrada: EntradaDeRegistro }) => {
      // Al editar vale la hora original, no la de ahora.
      const { comido_en, zona } = registro
      const completa = {
        ...entrada,
        comido_en: entrada.comido_en ?? comido_en,
        zona: entrada.zona ?? zona,
      }
      return conIntento([registro.id, completa], async (intento) => {
        const previos = mandados.current.get(registro.id) ?? new Set<string>()
        const viejos = [registro.id, ...[...previos].filter((id) => id !== intento.id)]
        mandados.current.set(registro.id, previos.add(intento.id))
        const nuevo = await reemplazarRegistro(viejos, completa, intento)
        mandados.current.delete(registro.id)
        return nuevo
      })
    },
    { invalida }
  )
}

export const useBorrarRegistro = () => useEscritura(borrarRegistro, { invalida })
