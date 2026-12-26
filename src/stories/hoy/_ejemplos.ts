import type { QueryKey } from '@tanstack/react-query'
import { claves } from '@/datos/claves'
import type { Comida } from '@/datos/comidas'
import type { Dia } from '@/datos/dias'
import type { Objetivo } from '@/datos/objetivos'
import type { ItemRegistrado, Momento, Registro } from '@/datos/registros'
import type { Sensaciones } from '@/datos/sensaciones'
import { aporte } from '@/lib/nutricion'
import type { Alimento } from '@/datos/alimentos'
import { instanteDelDia } from '@/lib/dia'
import { ARROZ_COCIDO, CARNE, CATALOGO, GUISO, HUEVO } from '../alimentos/_ejemplos'

/** Todo inventado. Las horas son del reloj de quien mira. */
const ZONA = Intl.DateTimeFormat().resolvedOptions().timeZone

export function item(alimento: Alimento, gramos: number, porcion: string | null): ItemRegistrado {
  return {
    id: `item-${alimento.id}`,
    alimento_id: alimento.id,
    nombre: alimento.nombre,
    cantidad: 1,
    porcion_nombre: porcion,
    gramos,
    orden: 0,
    ...aporte(alimento, gramos),
  }
}

export function registroDeEjemplo(
  dia: string,
  momento: Momento,
  hora: string,
  nombre: string,
  cambios: Partial<Registro> = {}
): Registro {
  return {
    id: `r-${momento}-${nombre}`,
    comido_en: instanteDelDia(dia, hora, ZONA).toISOString(),
    zona: ZONA,
    dia,
    nombre,
    comida_id: null,
    momento,
    tipo: 'detallado',
    tamano: null,
    items: [],
    ...cambios,
  }
}

/** A ojo y sin calorías: los totales del día quedan parciales. */
export function aOjoDeEjemplo(dia: string, momento: Momento, hora: string, nombre: string) {
  const sinDatos = { ...item(GUISO, 100, null), alimento_id: null, gramos: null, nombre }
  for (const n of [
    'kcal',
    'proteinas_g',
    'carbohidratos_g',
    'grasas_g',
    'fibra_g',
    'sodio_mg',
    'calcio_mg',
    'hierro_mg',
  ] as const) {
    sinDatos[n] = null
  }
  return registroDeEjemplo(dia, momento, hora, nombre, {
    tipo: 'estimacion',
    tamano: 'grande',
    items: [sinDatos],
  })
}

export const registrosDe = (dia: string): Registro[] => [
  registroDeEjemplo(dia, 'desayuno', '08:40', 'Huevos duros', {
    items: [{ ...item(HUEVO, 100, 'unidad'), cantidad: 2 }],
  }),
  registroDeEjemplo(dia, 'almuerzo', '13:10', 'Arroz con bife', {
    comida_id: 'c-arroz',
    items: [item(ARROZ_COCIDO, 150, 'plato'), item(CARNE, 110, 'bife')],
  }),
  aOjoDeEjemplo(
    dia,
    'almuerzo',
    '13:40',
    'Postre inventado de la abuela, el que lleva de todo un poco'
  ),
]

const ingrediente = (alimento: Alimento, gramos: number) => ({
  id: `ing-${alimento.id}`,
  alimento_id: alimento.id,
  porcion_id: null,
  cantidad: 1,
  gramos,
  orden: 0,
  alimento,
  porcion: null,
})

export function comidaDeEjemplo(id: string, nombre: string, momento: Momento | null): Comida {
  return {
    id,
    nombre,
    momento,
    favorita: false,
    archivada_en: null,
    ingredientes: [ingrediente(ARROZ_COCIDO, 150), ingrediente(CARNE, 110)],
  }
}

export const COMIDAS: Comida[] = [
  comidaDeEjemplo('c-siempre', 'Tostada con palta', null),
  comidaDeEjemplo('c-arroz', 'Arroz con bife', 'almuerzo'),
  comidaDeEjemplo('c-cena', 'Tortilla de papa', 'cena'),
  comidaDeEjemplo('c-desayuno', 'Avena con banana', 'desayuno'),
]

export const OBJETIVO: Objetivo = {
  id: 'o1',
  vigente_desde: '2020-01-01',
  kcal: 2000,
  proteinas_g: 90,
  carbohidratos_g: 220,
  grasas_g: 70,
  fibra_g: null,
}

export const diaVacio = (dia: string): Dia => ({
  dia,
  completo: false,
  sueno_horas: null,
  sueno_calidad: null,
  notas: null,
})
export const SIN_SENSACIONES: Sensaciones = { energia: null, digestion: null, deseo: null }

interface Cambios {
  registros?: Registro[]
  ocultar?: boolean
  objetivos?: Objetivo[]
  dia?: Partial<Dia>
  sensaciones?: Partial<Sensaciones>
  comidas?: Comida[]
  recientes?: Registro[]
}

/** Todas las consultas de la pantalla para un día, listas para sembrar. */
export function datosDeHoy(dia: string, cambios: Cambios = {}): [QueryKey, unknown][] {
  const c = 'u1'
  const {
    registros = registrosDe(dia),
    ocultar = false,
    objetivos = [OBJETIVO],
    comidas = COMIDAS,
    recientes = [aOjoDeEjemplo(dia, 'cena', '21:00', 'Pizza en lo de un amigo')],
  } = cambios
  return [
    [claves.registrosDelDia(c, dia), registros],
    [
      claves.preferencias(c),
      { ocultar_numeros: ocultar, consentimiento_version: 1, consentimiento_en: null },
    ],
    [claves.objetivos(c), objetivos],
    [claves.dia(c, dia), { ...diaVacio(dia), ...cambios.dia }],
    [claves.sensacionesDelDia(c, dia), { ...SIN_SENSACIONES, ...cambios.sensaciones }],
    [claves.alimentos(c), CATALOGO],
    [claves.comidas(c), comidas],
    ...(['desayuno', 'almuerzo', 'merienda', 'cena', 'colacion'] as const).map(
      (m): [QueryKey, unknown] => [claves.recientesDe(c, m), recientes]
    ),
  ]
}
