import { useQuery, useQueryClient } from '@tanstack/react-query'
import { claves } from '@/datos/claves'
import { base, exigirAlguna, exigirSinDatos, traerTodo } from '@/datos/cliente'
import { nuevoId, useCuenta, useEscritura } from '@/datos/escritura'
import { z } from '@/lib/validacion'

// ── Proveedores ──────────────────────────────────────────────────────────────

const IDS = ['openrouter', 'gemini', 'claude', 'grok'] as const
export type ProveedorIA = (typeof IDS)[number]

export interface DatosDelProveedor {
  id: ProveedorIA
  nombre: string
  /** La página oficial donde cada persona saca su clave. */
  dondeSeSacaLaClave: string
  /** Un id tal como lo pide el proveedor. */
  ejemplo: string
  /** Lo que conviene saber antes de cargar la clave, si hay algo particular. */
  aviso?: string
}

export const PROVEEDORES_IA: readonly DatosDelProveedor[] = [
  {
    id: 'openrouter',
    nombre: 'OpenRouter',
    dondeSeSacaLaClave: 'https://openrouter.ai/keys',
    ejemplo: 'google/gemini-3.8-flash',
  },
  {
    id: 'gemini',
    nombre: 'Gemini',
    dondeSeSacaLaClave: 'https://aistudio.google.com/apikey',
    ejemplo: 'gemini-3.8-flash',
  },
  {
    id: 'claude',
    nombre: 'Claude',
    dondeSeSacaLaClave: 'https://console.anthropic.com/settings/keys',
    ejemplo: 'claude-sonnet-5-6',
  },
  {
    id: 'grok',
    nombre: 'Grok',
    dondeSeSacaLaClave: 'https://console.x.ai',
    ejemplo: 'grok-4.7',
    aviso: 'xAI, la empresa de Grok, guarda una copia de lo que le mandás durante 30 días.',
  },
]

export const nombreDelProveedor = (id: ProveedorIA): string =>
  PROVEEDORES_IA.find((p) => p.id === id)!.nombre

// ── Errores ──────────────────────────────────────────────────────────────────

/** Los de las funciones: los de la IA (`LLMErrorKind`) y los propios. */
const CODIGOS = [
  'auth',
  'rate_limit',
  'no_credits',
  'model_not_found',
  'unsupported',
  'no_private_provider',
  'bad_request',
  'provider_error',
  'network',
  'malformed_response',
  'canceled',
  'SIN_CLAVE',
  'SIN_MODELO',
  'TEXTO_INVALIDO',
  'SIN_SESION',
  'SIN_ACCESO',
  'SIN_CONSENTIMIENTO',
  'RESPUESTA_INVALIDA',
  'CLAVE_ILEGIBLE',
  'ERROR_INTERNO',
] as const

export type CodigoDeIA =
  | (typeof CODIGOS)[number]
  /** No se llegó al servidor de Antojo. */
  | 'SIN_CONEXION'
  /** Una respuesta de error que no es de las funciones. */
  | 'DESCONOCIDO'

const TEXTO_PROPIO = {
  SIN_CONEXION: 'No pudimos conectarnos. Revisá tu conexión y probá de nuevo.',
  DESCONOCIDO: 'Algo falló de nuestro lado. Probá de nuevo en un momento.',
  RESPUESTA_INVALIDA: 'La respuesta llegó incompleta. Probá de nuevo.',
  canceled: 'Se canceló.',
}

/** El mensaje es para la persona. Nunca lleva la clave, lo que se escribió ni la respuesta del proveedor. */
export class ErrorDeIA extends Error {
  readonly code: CodigoDeIA
  readonly status: number | undefined

  constructor(code: CodigoDeIA, mensaje: string, status?: number) {
    super(mensaje)
    this.name = 'ErrorDeIA'
    this.code = code
    this.status = status
  }
}

const errorPropioDeIA = (code: keyof typeof TEXTO_PROPIO, status?: number) =>
  new ErrorDeIA(code, TEXTO_PROPIO[code], status)

/** Se arregla en Ajustes: cambiando la clave o el modelo. */
const DE_LA_CONFIGURACION: readonly CodigoDeIA[] = [
  'SIN_CLAVE',
  'SIN_MODELO',
  'CLAVE_ILEGIBLE',
  'auth',
  'no_credits',
  'model_not_found',
  'unsupported',
  'no_private_provider',
]

export const seArreglaEnAjustes = (error: unknown): boolean =>
  error instanceof ErrorDeIA && DE_LA_CONFIGURACION.includes(error.code)

const CUERPO_DE_ERROR = z.object({ error: z.string().min(1).max(300), code: z.enum(CODIGOS) })

/** Más que el tope de las funciones: solo corta si se perdió la respuesta. */
const TOPE = 90_000

async function llamar<T>(
  funcion: string,
  cuerpo: Record<string, unknown>,
  esquema: z.ZodType<T>,
  signal?: AbortSignal
): Promise<T> {
  // Ya cancelado: que no salga nada.
  if (signal?.aborted) throw errorPropioDeIA('canceled')
  const { data, error } = await base.functions.invoke<unknown>(funcion, {
    body: cuerpo,
    signal,
    timeout: TOPE,
  })
  if (signal?.aborted) throw errorPropioDeIA('canceled')
  if (error) {
    const respuesta: unknown = (error as { context?: unknown }).context
    if (!(respuesta instanceof Response)) throw errorPropioDeIA('SIN_CONEXION')
    const leido = CUERPO_DE_ERROR.safeParse(await respuesta.json().catch(() => null))
    if (!leido.success) throw errorPropioDeIA('DESCONOCIDO', respuesta.status)
    throw new ErrorDeIA(leido.data.code, leido.data.error, respuesta.status)
  }
  const leido = esquema.safeParse(data)
  if (!leido.success) throw errorPropioDeIA('RESPUESTA_INVALIDA')
  return leido.data
}

// ── Claves ───────────────────────────────────────────────────────────────────

const PROVEEDOR = z.enum(IDS)
const GUARDADA = z.object({ proveedor: PROVEEDOR, pista: z.string().max(4) })
const CLAVE = GUARDADA.extend({ updated_at: z.string() })

/** Que hay una clave, en qué termina y cuándo se guardó. La clave no se puede volver a leer. */
export type ClaveIA = z.infer<typeof CLAVE>
export type ClaveGuardada = z.infer<typeof GUARDADA>

export async function traerClavesIA(): Promise<ClaveIA[]> {
  const filas = await traerTodo((desde, hasta) =>
    // Sin `cifrada`: no hace falta en el dispositivo.
    base
      .from('claves_ia')
      .select('proveedor, pista, updated_at')
      .order('proveedor')
      .range(desde, hasta)
  )
  return z.array(CLAVE).parse(filas)
}

export function useClavesIA() {
  return useQuery({ queryKey: claves.clavesIA(useCuenta()), queryFn: traerClavesIA })
}

export interface ClaveAGuardar {
  proveedor: ProveedorIA
  clave: string
}

export const guardarClaveIA = ({ proveedor, clave }: ClaveAGuardar): Promise<ClaveGuardada> =>
  llamar('guardar-clave-ia', { proveedor, clave }, GUARDADA)

/**
 * A propósito no es una mutación de react-query: guardaría la clave en su caché, como variable, hasta minutos después.
 * Quien la usa maneja el «guardando» y el error.
 */
export function useGuardarClaveIA() {
  const consultas = useQueryClient()
  const cuenta = useCuenta()
  return async (entrada: ClaveAGuardar): Promise<ClaveGuardada> => {
    try {
      return await guardarClaveIA(entrada)
    } finally {
      // También si falló: pudo guardarse y perderse la respuesta.
      void consultas.invalidateQueries({ queryKey: claves.clavesIA(cuenta) })
    }
  }
}

export async function borrarClaveIA(proveedor: ProveedorIA): Promise<void> {
  await exigirAlguna(base.from('claves_ia').delete().eq('proveedor', proveedor).select('proveedor'))
}

export const useBorrarClaveIA = () =>
  useEscritura(borrarClaveIA, { invalida: (c) => [claves.clavesIA(c)] })

// ── Modelos ──────────────────────────────────────────────────────────────────

const MODELO = z.object({
  id: z.string().min(1),
  proveedor: PROVEEDOR,
  modelo: z.string().min(1),
  nombre: z.string().nullable(),
  predeterminado: z.boolean(),
  probado_en: z.string().nullable(),
})
export type ModeloIA = z.infer<typeof MODELO>

/** Cómo se lo nombra: con el nombre que le puso la persona o, si no, con su id. */
export const nombreDelModelo = ({ nombre, modelo }: Pick<ModeloIA, 'nombre' | 'modelo'>): string =>
  nombre ?? modelo

export async function traerModelosIA(): Promise<ModeloIA[]> {
  const filas = await traerTodo((desde, hasta) =>
    base
      .from('modelos_ia')
      .select('id, proveedor, modelo, nombre, predeterminado, probado_en')
      .order('created_at')
      .order('id')
      .range(desde, hasta)
  )
  return z.array(MODELO).parse(filas)
}

export function useModelosIA() {
  return useQuery({ queryKey: claves.modelosIA(useCuenta()), queryFn: traerModelosIA })
}

export type ModeloAGuardar = Pick<ModeloIA, 'proveedor' | 'modelo' | 'nombre'>

/** Devuelve el id. Si ya estaba, la base lo rechaza con `23505`. */
export async function guardarModeloIA(entrada: ModeloAGuardar): Promise<string> {
  const { proveedor, modelo, nombre } = entrada
  const id = nuevoId()
  await exigirSinDatos(base.from('modelos_ia').insert({ id, proveedor, modelo, nombre }))
  return id
}

export async function borrarModeloIA(id: string): Promise<void> {
  await exigirAlguna(base.from('modelos_ia').delete().eq('id', id).select('id'))
}

export async function elegirModeloIA(id: string): Promise<void> {
  await exigirSinDatos(base.rpc('elegir_modelo_ia', { p_id: id }))
}

/** Le hace un pedido mínimo al proveedor, con la clave de la persona. */
export async function probarModeloIA(id: string): Promise<void> {
  await llamar('probar-modelo-ia', { id }, z.object({ ok: z.literal(true) }))
}

const modelos = { invalida: (c: string) => [claves.modelosIA(c)] }

export const useGuardarModeloIA = () => useEscritura(guardarModeloIA, modelos)
export const useBorrarModeloIA = () => useEscritura(borrarModeloIA, modelos)
export const useElegirModeloIA = () =>
  useEscritura(elegirModeloIA, { ...modelos, enSerie: 'elegir-modelo-ia' })
export const useProbarModeloIA = () => useEscritura(probarModeloIA, modelos)

// ── Interpretar ──────────────────────────────────────────────────────────────

export const LARGO_DEL_TEXTO = 500
/** Lo que pasa de acá, la función lo descarta. */
export const MAXIMO_DE_ITEMS = 20

const NUMERO = z.number().positive()

/** Lo que no está acá se descarta al leer: si el modelo mandara calorías, no llegan a la pantalla. */
const INTERPRETACION = z.object({
  items: z
    .array(
      z.object({
        texto: z.string().max(LARGO_DEL_TEXTO),
        alimento_id: z.string().nullable(),
        porcion_id: z.string().nullable(),
        cantidad: NUMERO,
        gramos: NUMERO.nullable(),
      })
    )
    .max(MAXIMO_DE_ITEMS),
  modelo: z.string(),
})
export type Interpretacion = z.infer<typeof INTERPRETACION>
export type ItemInterpretado = Interpretacion['items'][number]

/** Una función y no un hook: lo que se escribió no pasa por la caché. Sin `modeloId` usa el predeterminado. */
export const interpretarComida = (
  texto: string,
  modeloId?: string,
  signal?: AbortSignal
): Promise<Interpretacion> =>
  llamar(
    'interpretar-comida',
    { texto, ...(modeloId ? { modelo_id: modeloId } : {}) },
    INTERPRETACION,
    signal
  )
