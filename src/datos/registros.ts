import { useQuery } from '@tanstack/react-query'
import { useCallback } from 'react'
import { normalizar } from '@/datos/alimentos'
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
import type { Comida } from '@/datos/comidas'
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
  'id' | 'comido_en' | 'zona' | 'dia' | 'nombre' | 'comida_id'
> & {
  momento: Momento
  tipo: 'detallado' | 'estimacion'
  tamano: Tamano | null
  items: ItemRegistrado[]
}

const COLUMNAS =
  'id, comido_en, zona, dia, nombre, comida_id, momento, tipo, tamano, items:registro_items(id, alimento_id, nombre, cantidad, porcion_nombre, gramos, orden, kcal, proteinas_g, carbohidratos_g, grasas_g, fibra_g, sodio_mg, calcio_mg, hierro_mg)'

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
  items: ItemARegistrar[]
}

export interface EstimacionARegistrar extends Cuando {
  momento: Momento
  nombre: string
  tamano?: Tamano | null
  /** Sin dato, vacío: el total del día queda parcial. */
  kcal?: number | null
}

export type EntradaDeRegistro =
  ({ tipo: 'detallado' } & ComidaARegistrar) | ({ tipo: 'estimacion' } & EstimacionARegistrar)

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

export async function registrar(entrada: EntradaDeRegistro, intento: Intento): Promise<Registrado> {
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
  }
  const p =
    entrada.tipo === 'estimacion'
      ? { ...comun, tamano: entrada.tamano ?? null, kcal: entrada.kcal ?? null }
      : {
          ...comun,
          comida_id: entrada.comida_id ?? null,
          items: entrada.items.map((i) => ({
            alimento_id: i.alimento_id,
            gramos: i.gramos,
            cantidad: i.cantidad ?? 1,
            porcion_nombre: i.porcion_nombre ?? null,
          })),
        }
  return leerRegistrado(await exigir(base.rpc('registrar_comida', { p })))
}

/** Lo que hace falta para volver a registrar lo mismo, o para abrirlo en el formulario. Sin hora: es la de ahora. */
export function entradaDesdeRegistro(registro: Registro): EntradaDeRegistro {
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

/** Una comida habitual, lista para `useRegistrarComida`. */
export function entradaDesdeComida(comida: Comida, momento: Momento): ComidaARegistrar {
  return {
    momento,
    nombre: comida.nombre,
    comida_id: comida.id,
    items: comida.ingredientes.map((i) => ({
      alimento_id: i.alimento_id,
      gramos: i.gramos,
      cantidad: i.cantidad,
      porcion_nombre: i.porcion?.nombre ?? null,
    })),
  }
}

const invalida = (c: string) => [claves.registros(c), claves.recientes(c)]

export function useRegistrarComida() {
  const conIntento = useIntentos()
  return useEscritura(
    (comida: ComidaARegistrar) =>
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
}

/** Registra de nuevo lo mismo, ahora. Los nutrientes se calculan con los valores de hoy del alimento. */
export function useRepetirRegistro() {
  const conIntento = useIntentos()
  return useEscritura(
    ({ registro, momento, comido_en, zona }: Repeticion) => {
      const contenido = [registro.id, momento, comido_en, zona]
      return conIntento(contenido, (intento) => {
        const entrada = entradaDesdeRegistro(registro)
        return registrar(
          { ...entrada, momento: momento ?? entrada.momento, comido_en, zona },
          intento
        )
      })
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

/** Cambia los datos sueltos sin tocar los ítems: la copia de los nutrientes queda como estaba. */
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

/** Primero carga el nuevo y después borra el viejo: si se corta en el medio sobra uno, pero no se pierde ninguno. */
export async function reemplazarRegistro(
  viejo: string,
  entrada: EntradaDeRegistro,
  intento: Intento
): Promise<Registrado> {
  const nuevo = await registrar(entrada, intento)
  // Puede no estar: lo borró un intento anterior cuya respuesta se perdió.
  await exigirSinDatos(base.from('registros').delete().eq('id', viejo))
  return nuevo
}

/** Para nombre, momento, hora o tamaño. Si cambian los ítems o las calorías, `useReemplazarRegistro`. */
export const useCambiarRegistro = () => useEscritura(cambiarRegistro, { invalida })

/** Cambia lo comido: un ítem guardado no se edita, así que se carga otro registro, con otro `id`, y se borra el anterior. */
export function useReemplazarRegistro() {
  const conIntento = useIntentos()
  return useEscritura(
    ({ registro, entrada }: { registro: Registro; entrada: EntradaDeRegistro }) => {
      // Al editar vale la hora original, no la de ahora.
      const { comido_en, zona } = registro
      const completa = {
        ...entrada,
        comido_en: entrada.comido_en ?? comido_en,
        zona: entrada.zona ?? zona,
      }
      return conIntento([registro.id, completa], (intento) =>
        reemplazarRegistro(registro.id, completa, intento)
      )
    },
    { invalida }
  )
}

export const useBorrarRegistro = () => useEscritura(borrarRegistro, { invalida })
