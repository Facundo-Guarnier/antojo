import { leerCantidad } from '@/components/alimentos/cantidades'
import { z } from '@/lib/validacion'

/** Lo que acepta la base. */
const MAXIMO = { rinde: 100, preparacion: 10_000 }

/** Cuántas porciones salen. */
export const unRinde = z.string().transform((texto, contexto): number => {
  const numero = leerCantidad(texto)
  if (numero !== null && numero <= MAXIMO.rinde) return numero
  contexto.addIssue({
    code: 'custom',
    message:
      numero === null
        ? 'Poné cuántas porciones salen, por ejemplo 4.'
        : `Entran hasta ${MAXIMO.rinde} porciones.`,
  })
  return z.NEVER
})

/** Vacía se guarda como `null`. */
export const unaPreparacion = z
  .string()
  .max(MAXIMO.preparacion, 'Es muy larga: entran hasta 10.000 letras.')
  .transform((texto) => (texto.trim() === '' ? null : texto))
