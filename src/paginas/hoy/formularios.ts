import { z } from '@/lib/validacion'

/** El tope de los nombres en la base. */
const LARGO_DEL_NOMBRE = 120

export const unNombre = z
  .string()
  .trim()
  .min(1, 'Poné un nombre.')
  .max(LARGO_DEL_NOMBRE, `Tiene que tener hasta ${LARGO_DEL_NOMBRE} letras.`)

/** Un número escrito a mano, con coma o punto. Vacío es «no lo sé»: `null`, nunca 0. */
const unNumeroOpcional = (maximo: number, siNoSirve: string) =>
  z
    .string()
    .trim()
    .transform((texto, contexto) => {
      if (texto === '') return null
      // «1.500» puede ser mil quinientos o uno y medio: no se adivina.
      const numero = /^\d{1,7}([.,]\d{1,2})?$/.test(texto) ? Number(texto.replace(',', '.')) : NaN
      if (numero <= maximo) return numero
      contexto.addIssue({ code: 'custom', message: siNoSirve })
      return z.NEVER
    })

export const unasKcal = unNumeroOpcional(
  20_000,
  'Poné solo el número, sin punto de miles. Por ejemplo, 650.'
)

const HORAS = /^(\d{1,2}):([0-5]\d)$/

/** «7,5», «7.5» o «7:30». */
export const horasDeSueno = z
  .string()
  .transform((texto) => {
    const reloj = HORAS.exec(texto.trim())
    return reloj
      ? String(Math.round((Number(reloj[1]) + Number(reloj[2]) / 60) * 100) / 100)
      : texto
  })
  .pipe(unNumeroOpcional(24, 'Poné las horas entre 0 y 24. Por ejemplo, 7,5.'))

/** Vacías se guardan como `null`. */
export const unasNotas = z
  .string()
  .max(2000, 'Entran hasta 2000 letras.')
  .transform((texto) => (texto.trim() === '' ? null : texto))

export type Leido<T> = { valor: T; error?: undefined } | { valor?: undefined; error: string }

export function leer<T>(esquema: z.ZodType<T, string>, texto: string): Leido<T> {
  const leido = esquema.safeParse(texto)
  return leido.success ? { valor: leido.data } : { error: leido.error.issues[0].message }
}
