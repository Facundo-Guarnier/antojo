import type { Alimento } from '@/datos/alimentos'

/** Alimentos y valores inventados. */
export function alimentoDeEjemplo(
  id: string,
  nombre: string,
  cambios: Partial<Omit<Alimento, 'porciones'>> & { porciones?: [nombre: string, gramos: number][] }
): Alimento {
  const { porciones = [], ...resto } = cambios
  return {
    id,
    dueno: null,
    nombre,
    sinonimos: [],
    archivado_en: null,
    estado: 'listo',
    origen: 'usda_sr',
    revision: 'sin_revisar',
    kcal: 100,
    proteinas_g: 5,
    carbohidratos_g: 10,
    grasas_g: 2,
    fibra_g: 1,
    sodio_mg: 50,
    calcio_mg: 20,
    hierro_mg: 1,
    porciones: porciones.map(([medida, gramos], orden) => ({
      id: `${id}-${orden}`,
      nombre: medida,
      gramos,
      orden,
      predeterminada: orden === 0,
    })),
    ...resto,
  }
}

export const ARROZ_COCIDO = alimentoDeEjemplo('arroz-cocido', 'Arroz blanco, cocido', {
  estado: 'cocido',
  sinonimos: ['arroz hervido'],
  kcal: 130,
  porciones: [
    ['plato', 150],
    ['cucharada sopera colmada', 25],
  ],
})
export const HUEVO = alimentoDeEjemplo('huevo', 'Huevo duro', {
  estado: 'cocido',
  revision: 'revisado',
  kcal: 150,
  porciones: [['unidad', 50]],
})
export const CARNE = alimentoDeEjemplo('carne', 'Carne vacuna magra (nalga), a la plancha', {
  estado: 'cocido',
  sinonimos: ['bife'],
  kcal: 200,
  porciones: [['bife', 110]],
})
/** Propio, sin porciones y sin calorías. */
export const GUISO = alimentoDeEjemplo('guiso', 'Guiso de azúcar y arroz inventado', {
  dueno: 'u1',
  origen: 'manual',
  estado: 'cocido',
  kcal: null,
})

export const CATALOGO: Alimento[] = [
  ARROZ_COCIDO,
  alimentoDeEjemplo('arroz-crudo', 'Arroz blanco, crudo', {
    estado: 'crudo',
    kcal: 360,
    porciones: [['taza', 185]],
  }),
  alimentoDeEjemplo('azucar', 'Azúcar', { kcal: 390, porciones: [['cucharadita', 4]] }),
  CARNE,
  GUISO,
  HUEVO,
]
