import type { ProveedorIA } from '@/datos/ia'
import { z } from '@/lib/validacion'

/** Lo que se pega de la página del proveedor. Un espacio en el medio es que se copió de más. */
export const UNA_CLAVE = z
  .string()
  .trim()
  .min(1, 'Pegá la clave.')
  .min(8, 'Es muy corta: copiala entera.')
  .max(500, 'Es muy larga: copiá solo la clave.')
  .regex(/^[\x21-\x7e]+$/, 'Tiene espacios o letras que una clave no lleva: copiala de nuevo.')

/** Google lista los suyos con `models/` adelante. */
export const unModelo = (proveedor: ProveedorIA) =>
  z
    .string()
    .trim()
    .transform((id) => (proveedor === 'gemini' ? id.replace(/^models\//, '') : id))
    .pipe(
      z
        .string()
        .min(1, 'Poné el id del modelo.')
        .max(200, 'Es muy largo.')
        .regex(/^\S+$/, 'El id no lleva espacios.')
        .refine(
          (id) => id.includes('/') === (proveedor === 'openrouter'),
          proveedor === 'openrouter'
            ? 'En OpenRouter el id lleva una barra: empresa/modelo.'
            : 'Acá el id va sin barra. Con barra son los de OpenRouter.'
        )
    )

/** Vacío es «sin nombre». */
export const UN_NOMBRE_OPCIONAL = z
  .string()
  .trim()
  .max(80, 'Entran hasta 80 letras.')
  .transform((nombre) => nombre || null)
