import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/datos/tipos-de-la-base'
import { supabase } from '@/lib/supabase'

/** El cliente de la app con los tipos del esquema. */
export const base = supabase as unknown as SupabaseClient<Database, 'antojo'>

type Tablas = Database['antojo']['Tables']
export type Fila<T extends keyof Tablas> = Tablas[T]['Row']

/** Los que la base manda con nombre (docs/dominio.md). `no_existe` también se usa acá: no hay una fila propia con ese id. */
const CON_NOMBRE = [
  'sin_acceso',
  'sin_consentimiento',
  'falta_id',
  'id_en_uso',
  'items_invalidos',
  'ingredientes_invalidos',
  'alimento_no_disponible',
  'plan_no_disponible',
  'comida_no_disponible',
  'tanda_no_disponible',
  'sin_porciones',
  'porciones_invalidas',
  'app_desactualizada',
  'no_existe',
] as const

export type Motivo =
  | (typeof CON_NOMBRE)[number]
  /** Se quiso borrar un alimento que usa una comida: se archiva. */
  | 'en_uso'
  /** Un valor fuera de lo que acepta la base. */
  | 'dato_invalido'
  /** La app abierta tiene otro texto de consentimiento que el vigente: hay que recargarla. */
  | 'version_desactualizada'
  /** Otro dispositivo ajustó la tanda después de leerla. */
  | 'tanda_cambiada'
  | 'respuesta_invalida'

function motivoDe(codigo: string, mensaje: string): Motivo | null {
  const conNombre = CON_NOMBRE.find((m) => m === mensaje)
  if (conNombre) return conNombre
  if (codigo === '23503') return 'en_uso'
  if (/^22/.test(codigo) || codigo === '23514' || codigo === '23502') return 'dato_invalido'
  return null
}

interface Detalle {
  motivo: Motivo | null
  code?: string
  status?: number
}

/**
 * Lo que tiran todas las funciones de `src/datos`. `code` y `status` son los que miran `causaDeError` y los reintentos.
 * El mensaje nunca es el de la base, que puede citar lo que escribió la persona.
 */
export class ErrorDeDatos extends Error {
  readonly motivo: Motivo | null
  readonly code: string | undefined
  readonly status: number | undefined

  constructor(mensaje: string, { motivo, code, status }: Detalle) {
    super(mensaje)
    this.name = 'ErrorDeDatos'
    this.motivo = motivo
    this.code = code
    this.status = status
  }
}

export function errorPropio(motivo: Motivo, status?: number): ErrorDeDatos {
  return new ErrorDeDatos(motivo, { motivo, status })
}

/** supabase-js no tira: devuelve el error al lado de los datos. */
export interface Respuesta<T> {
  data: T
  error: { code?: string; message: string } | null
  status: number
}

function aErrorDeDatos({ error, status }: Respuesta<unknown>): ErrorDeDatos {
  const { code, message } = error!
  const motivo = motivoDe(code ?? '', message)
  // Sin código no hubo respuesta de la base: el mensaje es el de la red, y `causaDeError` lo reconoce por él.
  const mensaje = motivo ?? (code ? `La base respondió ${code}` : message)
  return new ErrorDeDatos(mensaje, { motivo, code, status: status || undefined })
}

/** Los datos, o tira. */
export async function exigir<T>(consulta: PromiseLike<Respuesta<T>>): Promise<NonNullable<T>> {
  const respuesta = await consulta
  if (respuesta.error) throw aErrorDeDatos(respuesta)
  if (respuesta.data === null || respuesta.data === undefined) throw errorPropio('no_existe', 404)
  return respuesta.data
}

/** Para lo que no devuelve nada, o puede no encontrar la fila. */
export async function exigirSinDatos<T>(consulta: PromiseLike<Respuesta<T>>): Promise<T> {
  const respuesta = await consulta
  if (respuesta.error) throw aErrorDeDatos(respuesta)
  return respuesta.data
}

/** Para un UPDATE o DELETE con `.select('id')`: los permisos no fallan, dejan 0 filas. */
export async function exigirAlguna(consulta: PromiseLike<Respuesta<unknown[] | null>>) {
  if ((await exigir(consulta)).length === 0) throw errorPropio('no_existe', 404)
}

/** El tope de filas por respuesta de PostgREST, que corta sin avisar. */
export const TAMANO_DE_PAGINA = 1000

/** Un conjunto completo, de a páginas. El orden tiene que terminar en una columna única o se saltean filas. */
export async function traerTodo<T>(
  pagina: (desde: number, hasta: number) => PromiseLike<Respuesta<T[] | null>>
): Promise<T[]> {
  const filas: T[] = []
  for (;;) {
    const lote = await exigir(pagina(filas.length, filas.length + TAMANO_DE_PAGINA - 1))
    filas.push(...lote)
    if (lote.length < TAMANO_DE_PAGINA) return filas
  }
}
