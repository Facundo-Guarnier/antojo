import { useQuery } from '@tanstack/react-query'
import { normalizar } from '@/datos/alimentos'
import { claves } from '@/datos/claves'
import { base, exigir, exigirAlguna, exigirSinDatos, traerTodo, type Fila } from '@/datos/cliente'
import { useCuenta, useEscritura, useIntentos } from '@/datos/escritura'
import type { PARA_EDITAR } from '@/datos/paraEditar'
import type { ValorDeSensacion } from '@/datos/sensaciones'
import { instanteDelDia } from '@/lib/dia'

export const TIPOS_DE_EVENTO = [
  'cita',
  'intimo',
  'reunion',
  'entrenamiento',
  'exigente',
  'otro',
] as const
export type TipoDeEvento = (typeof TIPOS_DE_EVENTO)[number]

/** Lo que se contesta después. Todo es opcional. */
export interface Resultado {
  salio: ValorDeSensacion | null
  energia: ValorDeSensacion | null
  digestion: ValorDeSensacion | null
  deseo: ValorDeSensacion | null
  /** Calidad del encuentro. Solo en una cita o una noche íntima: en otro tipo la base lo rechaza. */
  encuentro: ValorDeSensacion | null
  comentario: string | null
}

export type Evento = Pick<
  Fila<'eventos'>,
  'id' | 'dia' | 'nombre' | 'criterios' | 'sin_respuesta'
> &
  Resultado & {
    tipo: TipoDeEvento
    /** `'HH:mm'`. Antes de las 04:00 es la madrugada en que termina ese día. */
    hora: string | null
  }

export const admiteEncuentro = (tipo: TipoDeEvento) => tipo === 'cita' || tipo === 'intimo'

export function tieneResultado(evento: Resultado): boolean {
  const { salio, energia, digestion, deseo, encuentro, comentario } = evento
  return [salio, energia, digestion, deseo, encuentro, comentario].some((v) => v !== null)
}

/** Cuánto se espera desde la hora del evento para preguntar. */
const HORAS_DE_EVENTO = 2

/** Si ya se puede preguntar cómo salió. Sin hora, recién al día siguiente. */
export function yaPaso(
  { dia, hora }: Pick<Evento, 'dia' | 'hora'>,
  { hoy, ahora, zona }: { hoy: string; ahora: Date; zona: string }
): boolean {
  if (dia > hoy) return false
  // También si ya es otro día: a las 04:00 uno de las 03:30 recién empieza.
  if (!hora) return dia < hoy
  return ahora.getTime() >= instanteDelDia(dia, hora, zona).getTime() + HORAS_DE_EVENTO * 3_600_000
}

const COLUMNAS =
  'id, dia, hora, tipo, nombre, criterios, salio, energia, digestion, deseo, encuentro, comentario, sin_respuesta'

function leerEvento(fila: unknown): Evento {
  const evento = fila as Evento
  // Postgres manda los segundos.
  return { ...evento, hora: evento.hora?.slice(0, 5) ?? null }
}

/** Los de entre dos días, los dos incluidos. Los de madrugada van al final de su día; los que no tienen hora, primero. */
export async function traerEventos(desde: string, hasta: string): Promise<Evento[]> {
  const filas = await traerTodo((d, h) =>
    base
      .from('eventos')
      .select(COLUMNAS)
      .gte('dia', desde)
      .lte('dia', hasta)
      .order('dia')
      .order('id')
      .range(d, h)
  )
  const orden = ({ hora }: Evento) => (hora === null ? '' : hora < '04:00' ? `3${hora}` : hora)
  return filas
    .map(leerEvento)
    .sort((a, b) => a.dia.localeCompare(b.dia) || orden(a).localeCompare(orden(b)))
}

export function useEventos(desde: string, hasta = desde) {
  return useQuery({
    queryKey: claves.eventosEntre(useCuenta(), desde, hasta),
    queryFn: () => traerEventos(desde, hasta),
  })
}

export function useEvento(id: string, opciones?: typeof PARA_EDITAR) {
  return useQuery({
    queryKey: claves.evento(useCuenta(), id),
    queryFn: async () =>
      leerEvento(await exigir(base.from('eventos').select(COLUMNAS).eq('id', id).maybeSingle())),
    ...opciones,
  })
}

/** Los criterios de los últimos eventos, primero los más usados: para elegirlos con un toque. */
export function criteriosUsados(eventos: readonly Pick<Evento, 'criterios'>[]): string[] {
  const veces = new Map<string, { texto: string; n: number }>()
  for (const texto of eventos.flatMap((e) => e.criterios)) {
    const clave = normalizar(texto)
    const previo = veces.get(clave)
    if (previo) previo.n++
    else veces.set(clave, { texto, n: 1 })
  }
  return [...veces.values()].sort((a, b) => b.n - a.n).map(({ texto }) => texto)
}

export function useCriteriosUsados() {
  return useQuery({
    queryKey: claves.criterios(useCuenta()),
    queryFn: () =>
      exigir(
        base
          .from('eventos')
          .select('criterios')
          .order('dia', { ascending: false })
          .order('id')
          .limit(100)
      ),
    select: criteriosUsados,
  })
}

export interface EventoAGuardar {
  /** Sin él, lo pone cada intento. */
  id?: string
  /** Es un cambio en uno guardado. Si ya no está tira `no_existe`, en vez de crearlo de nuevo. */
  yaExiste?: boolean
  dia: string
  hora: string | null
  tipo: TipoDeEvento
  nombre: string | null
  criterios: string[]
  /** Pasa a una fecha que no llegó: lo contestado era de la anterior, así que se borra y se vuelve a preguntar. */
  preguntarDeNuevo?: boolean
}

const SIN_CONTESTAR: Resultado & { sin_respuesta: boolean } = {
  salio: null,
  energia: null,
  digestion: null,
  deseo: null,
  encuentro: null,
  comentario: null,
  sin_respuesta: false,
}

export async function guardarEvento(evento: EventoAGuardar & { id: string }): Promise<string> {
  const { id, yaExiste, dia, hora, tipo, nombre, criterios, preguntarDeNuevo } = evento
  const fila = {
    dia,
    hora,
    tipo,
    nombre,
    criterios,
    // En los otros tipos esa pregunta no existe, y la base no la acepta.
    ...(admiteEncuentro(tipo) ? {} : { encuentro: null }),
    ...(preguntarDeNuevo ? SIN_CONTESTAR : {}),
  }
  if (yaExiste) {
    await exigirAlguna(base.from('eventos').update(fila).eq('id', id).select('id'))
  } else {
    await exigirSinDatos(base.from('eventos').upsert({ id, ...fila }, { onConflict: 'id' }))
  }
  return id
}

export type ResultadoAGuardar = { id: string } & Partial<Resultado> & { sin_respuesta?: boolean }

export async function guardarResultado({ id, ...cambios }: ResultadoAGuardar): Promise<void> {
  await exigirAlguna(base.from('eventos').update(cambios).eq('id', id).select('id'))
}

export async function borrarEvento(id: string): Promise<void> {
  await exigirAlguna(base.from('eventos').delete().eq('id', id).select('id'))
}

const invalida = (c: string) => [claves.eventos(c)]

export function useGuardarEvento() {
  const conIntento = useIntentos()
  return useEscritura(
    (evento: EventoAGuardar) =>
      conIntento(evento, (intento) => guardarEvento({ ...evento, id: evento.id ?? intento.id })),
    { invalida }
  )
}
/** Lo que se contesta en «¿cómo salió?», de a un dato. */
export const useGuardarResultado = () =>
  useEscritura(guardarResultado, { invalida, enSerie: 'eventos' })
/** Lo planeado para ese evento queda, sin el evento. */
export const useBorrarEvento = () =>
  useEscritura(borrarEvento, { invalida: (c) => [claves.eventos(c), claves.plan(c)] })
