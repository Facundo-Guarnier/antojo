/**
 * Las claves de IA, cifradas con AES-GCM. La clave maestra vive solo en los secretos del servidor.
 *
 * Formato: `v1.<iv>.<datos>`, en base64url. La cuenta y el proveedor van como datos autenticados: el texto cifrado copiado a la
 * fila de otra persona, o a la de otro proveedor, no se puede descifrar.
 */
import { ErrorDeFuncion, errorInterno } from './errores.ts'
import type { ProveedorIA } from './proveedores-ia.ts'

export interface DuenoDeLaClave {
  dueno: string
  proveedor: ProveedorIA
}

const VERSION = 'v1'
const FORMATO = /^v1\.([A-Za-z0-9_-]{16})\.([A-Za-z0-9_-]{22,})$/
const LARGO_DEL_IV = 12

const aBase64url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')

const deBase64 = (texto: string): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(atob(texto.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))

async function importarMaestra(maestra: string): Promise<CryptoKey> {
  let bytes: Uint8Array<ArrayBuffer>
  try {
    bytes = deBase64(maestra.trim())
  } catch {
    throw errorInterno('ANTOJO_CLAVE_MAESTRA_IA no es base64')
  }
  // AES acepta también 16 y 24: una clave cortada al copiarla pasaría sin aviso.
  if (bytes.length !== 32) throw errorInterno('ANTOJO_CLAVE_MAESTRA_IA falta o no mide 32 bytes')
  return crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt'])
}

const autenticados = ({ dueno, proveedor }: DuenoDeLaClave) =>
  new TextEncoder().encode(`${VERSION}:${dueno.toLowerCase()}:${proveedor}`)

export async function cifrarClave(
  clave: string,
  de: DuenoDeLaClave,
  maestra: string
): Promise<string> {
  const llave = await importarMaestra(maestra)
  const iv = crypto.getRandomValues(new Uint8Array(LARGO_DEL_IV))
  const datos = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: autenticados(de) },
    llave,
    new TextEncoder().encode(clave)
  )
  return `${VERSION}.${aBase64url(iv)}.${aBase64url(new Uint8Array(datos))}`
}

/** `CLAVE_ILEGIBLE` si la fila no es de esta cuenta y proveedor, se alteró, o cambió la clave maestra. */
export async function descifrarClave(
  cifrada: string,
  de: DuenoDeLaClave,
  maestra: string
): Promise<string> {
  const llave = await importarMaestra(maestra)
  try {
    const [, iv, datos] = FORMATO.exec(cifrada)!
    const clara = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: deBase64(iv), additionalData: autenticados(de) },
      llave,
      deBase64(datos)
    )
    return new TextDecoder().decode(clara)
  } catch {
    throw new ErrorDeFuncion(
      'CLAVE_ILEGIBLE',
      400,
      'No pudimos leer tu clave guardada. Cargala de nuevo en Ajustes.'
    )
  }
}
