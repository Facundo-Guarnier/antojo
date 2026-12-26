import { z } from '@/lib/validacion'
import { leerCantidad } from '@/components/alimentos/cantidades'

/** Como `leerCantidad`, pero acepta el cero: en un nutriente «0» es un dato y vacío es «no se sabe». */
export function leerNumero(texto: string): number | null {
  return /^0+([.,]0*)?$/.test(texto.trim()) ? 0 : leerCantidad(texto)
}

function porQueNoSirve(texto: string): string {
  return /^\d{1,3}\.\d{3}$/.test(texto.trim())
    ? 'No se sabe si el punto es de miles o de decimales. Escribilo sin punto, o con coma.'
    : 'Poné solo el número, con coma para los decimales.'
}

/** Devuelve qué está mal, o `null`. */
type Control = (numero: number) => string | null

export const mayorQueCero: Control = (n) =>
  n > 0 ? null : 'Tiene que ser mayor que cero. Si no lo sabés, dejalo vacío.'

/** Un número escrito a mano. Vacío es `null`: «sin dato», nunca 0. */
export const numeroOpcional = (...controles: Control[]) =>
  z.string().transform((texto, contexto): number | null => {
    if (texto.trim() === '') return null
    const numero = leerNumero(texto)
    const problema =
      numero === null
        ? porQueNoSirve(texto)
        : (controles.map((c) => c(numero)).find((p) => p !== null) ?? null)
    if (problema === null) return numero
    contexto.addIssue({ code: 'custom', message: problema })
    return z.NEVER
  })

/** Los gramos de una porción: hacen falta para poder calcular. */
export const gramosDeUnaPorcion = z.string().transform((texto, contexto): number => {
  const numero = leerNumero(texto)
  const problema =
    texto.trim() === ''
      ? 'Poné cuántos gramos pesa.'
      : numero === null
        ? porQueNoSirve(texto)
        : numero <= 0
          ? 'Tiene que ser mayor que cero.'
          : numero > 100_000
            ? 'Es más de lo que se puede guardar.'
            : null
  if (problema === null && numero !== null) return numero
  contexto.addIssue({ code: 'custom', message: problema ?? '' })
  return z.NEVER
})

export const nombreObligatorio = (maximo: number) =>
  z
    .string()
    .trim()
    .min(1, 'Poné un nombre.')
    .max(maximo, `Es muy largo: entran hasta ${maximo} letras.`)

/** El primer error de cada campo, con el camino como clave: `nombre`, `porciones.0.gramos`. */
export function erroresPorCampo(error: z.ZodError | undefined): Record<string, string> {
  const errores: Record<string, string> = {}
  for (const { path, message } of error?.issues ?? []) errores[path.join('.')] ??= message
  return errores
}
