/**
 * Reporte de errores. Parte de `tools/errores/`, con una regla más estricta: acá no sale ningún texto libre.
 *
 * El mensaje de un error de la base puede traer el dato que falló (`invalid input syntax for type numeric: "…"`), o sea
 * una comida, una nota o una sensación. Ningún patrón reconoce eso, así que no se redacta: el mensaje, `details` y
 * `hint` no se mandan ni se escriben en la consola. Alcanza con el tipo, el código y en qué archivo pasó.
 */

export interface Contexto {
  /** Dónde pasó: `raiz`, `ruta /comidas`. Sin parámetros: lo que siga a `?` o `#` se descarta. */
  donde: string
  /** Los componentes de React que estaban dibujándose. Solo nombres. */
  componentes?: string | null
}

export interface ReporteDeError {
  tipo: string
  codigo?: string
  estado?: number
  donde: string
  /** Archivo y línea, sin el mensaje. */
  pila: string[]
  componentes: string[]
}

export interface ProveedorErrores {
  readonly nombre: string
  reportar(reporte: ReporteDeError): void
}

let proveedor: ProveedorErrores | null = null

export function configurarReporteDeErrores(nuevo: ProveedorErrores | null) {
  proveedor = nuevo
}

const MAXIMO_DE_LINEAS = 5

/**
 * `at Funcion (https://…/archivo.js:1:2)` de Chrome y `funcion@https://…/archivo.js:1:2` de Firefox y Safari.
 * El nombre suelto se busca solo desde donde empieza: probar desde cada letra trababa con renglones largos.
 */
const UBICACION =
  /((?:https?|file):\/\/[^\s?#)]+|(?<![^\s/()@])[^\s/()@]+\.[jt]sx?)(?:[?#][^\s:)]*)?(:\d+:\d+)\)?$/

/** Archivo y línea de cada renglón. Lo que no tenga esa forma se descarta: el mensaje ocupa los primeros. */
function ubicaciones(pila: unknown): string[] {
  if (typeof pila !== 'string') return []
  return pila
    .split('\n')
    .filter((renglon) => /^\s*at\s|^[^\s]*@/.test(renglon))
    .flatMap((renglon) => {
      const [, archivo, posicion] = UBICACION.exec(renglon.trim()) ?? []
      return archivo ? [`${archivo.split(/[\\/]/).pop()}${posicion}`] : []
    })
    .slice(0, MAXIMO_DE_LINEAS)
}

function nombresDeComponentes(pila: string | null | undefined): string[] {
  // La sangría no puede saltar de línea: con `\s*`, muchas líneas vacías seguidas trababan la búsqueda.
  return [...(pila ?? '').matchAll(/^(?:(?![\n\r\u2028\u2029])\s)*(?:at\s+)?([A-Z]\w*)/gm)]
    .map(([, nombre]) => nombre)
    .slice(0, MAXIMO_DE_LINEAS)
}

/** Los códigos de Postgres (`23505`, `42P01`) y de PostgREST (`PGRST116`). Otra cosa puede ser un texto. */
const CODIGO = /^(?:PGRST\w{1,3}|\d[0-9A-Z]{4}|P0\d{3})$/
const TIPO = /^[A-Z][A-Za-z]{0,39}Error$/

export function resumirError(error: unknown, { donde, componentes }: Contexto): ReporteDeError {
  const { name, code, status, stack } = (error ?? {}) as Record<string, unknown>
  return {
    tipo: typeof name === 'string' && TIPO.test(name) ? name : 'Error',
    ...(typeof code === 'string' && CODIGO.test(code) ? { codigo: code } : {}),
    ...(typeof status === 'number' ? { estado: status } : {}),
    donde: donde.split(/[?#]/)[0],
    pila: ubicaciones(stack),
    componentes: nombresDeComponentes(componentes),
  }
}

export function reportarError(error: unknown, contexto: Contexto): void {
  const reporte = resumirError(error, contexto)
  // Haya proveedor o no: un error no puede desaparecer.
  console.error('[error]', reporte)
  try {
    proveedor?.reportar(reporte)
  } catch {
    console.error('[error] falló el reporte')
  }
}
