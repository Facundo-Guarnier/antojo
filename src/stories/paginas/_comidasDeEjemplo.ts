import type { Alimento } from '@/datos/alimentos'
import type { Comida, Ingrediente } from '@/datos/comidas'
import {
  alimentoDeEjemplo,
  ARROZ_COCIDO,
  CARNE,
  CATALOGO,
  GUISO,
  HUEVO,
} from '../alimentos/_ejemplos'

/** Comidas, alimentos y valores inventados. */
function ingrediente(alimento: Alimento, cantidad: number, orden: number): Ingrediente {
  const porcion = alimento.porciones[0]
  return {
    id: `${alimento.id}-${orden}`,
    alimento_id: alimento.id,
    porcion_id: porcion?.id ?? null,
    cantidad: porcion ? cantidad : 1,
    gramos: porcion ? porcion.gramos * cantidad : 100 * cantidad,
    orden,
    alimento,
    porcion: porcion ? { nombre: porcion.nombre, gramos: porcion.gramos } : null,
  }
}

export function comidaDeEjemplo(
  id: string,
  nombre: string,
  alimentos: [Alimento, number][],
  cambios: Partial<Comida> = {}
): Comida {
  return {
    id,
    nombre,
    momento: null,
    favorita: false,
    archivada_en: null,
    rinde: null,
    preparacion: null,
    ingredientes: alimentos.map(([a, cantidad], i) => ingrediente(a, cantidad, i)),
    ...cambios,
  }
}

export const ARROZ_CON_HUEVO = comidaDeEjemplo(
  'c1',
  'Arroz con huevo',
  [
    [ARROZ_COCIDO, 1.5],
    [HUEVO, 2],
  ],
  { momento: 'almuerzo', favorita: true }
)
export const COMIDAS: Comida[] = [
  ARROZ_CON_HUEVO,
  comidaDeEjemplo(
    'c2',
    'Bife con guiso de la semana y ensalada inventada para probar',
    [
      [CARNE, 1],
      [GUISO, 2],
      [ARROZ_COCIDO, 1],
      [HUEVO, 1],
    ],
    { momento: 'cena' }
  ),
  comidaDeEjemplo('c3', 'Guiso solo', [[GUISO, 3]]),
]
/** Rinde 4. */
export const RECETA = comidaDeEjemplo(
  'r1',
  'Guiso inventado para toda la semana',
  [
    [ARROZ_COCIDO, 2],
    [CARNE, 4],
  ],
  {
    momento: 'cena',
    rinde: 4,
    preparacion: 'Cortar la carne en cubos y dorarla.\nSumar el arroz y cocinar 20 minutos.',
  }
)
export const COMIDA_ARCHIVADA = comidaDeEjemplo('c9', 'Merienda de antes', [[HUEVO, 1]], {
  momento: 'merienda',
  archivada_en: '2026-03-10T12:00:00Z',
})

export const YOGUR_PROPIO = alimentoDeEjemplo('yogur', 'Yogur inventado de la etiqueta', {
  dueno: 'u1',
  origen: 'etiqueta',
  kcal: 72.5,
  fibra_g: null,
  hierro_mg: null,
  porciones: [
    ['pote', 190],
    ['cucharada', 15],
  ],
})
export const ALIMENTOS: Alimento[] = [...CATALOGO, YOGUR_PROPIO]
export const ALIMENTO_ARCHIVADO = alimentoDeEjemplo('galletitas', 'Galletitas de antes', {
  dueno: 'u1',
  origen: 'manual',
  archivado_en: '2026-03-10T12:00:00Z',
})
