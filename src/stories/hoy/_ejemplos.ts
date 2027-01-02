import type { QueryKey } from '@tanstack/react-query'
import { claves } from '@/datos/claves'
import type { Comida } from '@/datos/comidas'
import type { Dia } from '@/datos/dias'
import type { Objetivo } from '@/datos/objetivos'
import type { Evento } from '@/datos/eventos'
import type { Planeada, TandaPlaneada } from '@/datos/plan'
import type { Tanda } from '@/datos/tandas'
import type { ItemRegistrado, Momento, Registro } from '@/datos/registros'
import type { Sensaciones } from '@/datos/sensaciones'
import { DIAS_PARA_PREGUNTAR } from '@/components/eventos/describirEvento'
import { aporte } from '@/lib/nutricion'
import type { Alimento } from '@/datos/alimentos'
import { instanteDelDia, sumarDias } from '@/lib/dia'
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
    tanda_id: null,
    tanda_porciones: null,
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
    rinde: null,
    preparacion: null,
    ingredientes: [ingrediente(ARROZ_COCIDO, 150), ingrediente(CARNE, 110)],
  }
}

/** Rinde 4. */
export const RECETA: Comida = {
  ...comidaDeEjemplo('c-locro', 'Locro inventado', 'cena'),
  rinde: 4,
  preparacion: 'Picar todo.\nCocinar dos horas a fuego bajo.',
  ingredientes: [ingrediente(ARROZ_COCIDO, 400), ingrediente(CARNE, 600)],
}

/** Salieron 4, quedan 3 y una ya está planeada. */
export const tandaDeEjemplo = (dia: string, cambios: Partial<Tanda> = {}): Tanda => ({
  id: 't-locro',
  comida_id: RECETA.id,
  nombre: RECETA.nombre,
  cocinada_el: dia,
  porciones: 4,
  descartadas: 0,
  quedan: 3,
  reservadas: 1,
  ...cambios,
})

/** La misma, como viene con una planeada: lo que llevó entera. */
export const tandaPlaneada = (dia: string): TandaPlaneada => ({
  id: 't-locro',
  nombre: RECETA.nombre,
  cocinada_el: dia,
  porciones: 4,
  items: [
    { ...item(ARROZ_COCIDO, 400, null), gramos: 400 },
    { ...item(CARNE, 600, null), gramos: 600 },
  ],
})

export const COMIDAS: Comida[] = [
  comidaDeEjemplo('c-siempre', 'Tostada con palta', null),
  comidaDeEjemplo('c-arroz', 'Arroz con bife', 'almuerzo'),
  comidaDeEjemplo('c-cena', 'Tortilla de papa', 'cena'),
  comidaDeEjemplo('c-desayuno', 'Avena con banana', 'desayuno'),
]

export function planeadaDeEjemplo(
  dia: string,
  momento: Momento,
  cambios: Partial<Planeada> = {}
): Planeada {
  const comida = cambios.comida ?? null
  return {
    id: `p-${momento}`,
    dia,
    momento,
    nombre: comida?.nombre ?? 'Tarta inventada',
    comida_id: comida?.id ?? null,
    comida,
    porciones: 1,
    tanda_id: cambios.tanda?.id ?? null,
    tanda: null,
    tamano: null,
    kcal: null,
    evento_id: null,
    salteada: false,
    registro: null,
    ...cambios,
  }
}

/** Una habitual, una a ojo, una salteada y una que ya se comió. */
export const planDe = (dia: string): Planeada[] => [
  planeadaDeEjemplo(dia, 'desayuno', {
    comida: COMIDAS[3],
    registro: { id: 'r-1', nombre: 'Huevos duros', comida_id: null, dia },
  }),
  planeadaDeEjemplo(dia, 'almuerzo', { comida: COMIDAS[1] }),
  planeadaDeEjemplo(dia, 'merienda', { nombre: 'Licuado inventado', salteada: true }),
  planeadaDeEjemplo(dia, 'cena', { tamano: 'normal' }),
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
  tandas?: Tanda[]
  recientes?: Registro[]
  plan?: Planeada[]
  eventos?: Evento[]
}

/** Todas las consultas de la pantalla para un día, listas para sembrar. */
export function datosDeHoy(dia: string, cambios: Cambios = {}): [QueryKey, unknown][] {
  const c = 'u1'
  const {
    registros = registrosDe(dia),
    ocultar = false,
    objetivos = [OBJETIVO],
    comidas = COMIDAS,
    tandas = [],
    recientes = [aOjoDeEjemplo(dia, 'cena', '21:00', 'Pizza en lo de un amigo')],
    plan = [],
    eventos = [],
  } = cambios
  return [
    [claves.registrosDelDia(c, dia), registros],
    [claves.planEntre(c, dia, dia), plan],
    [claves.eventosEntre(c, dia, dia), eventos],
    // El rango que se pide mirando hoy.
    [claves.eventosEntre(c, sumarDias(dia, -DIAS_PARA_PREGUNTAR), sumarDias(dia, 1)), eventos],
    [
      claves.preferencias(c),
      { ocultar_numeros: ocultar, consentimiento_version: 2, consentimiento_en: null },
    ],
    [claves.objetivos(c), objetivos],
    [claves.dia(c, dia), { ...diaVacio(dia), ...cambios.dia }],
    [claves.sensacionesDelDia(c, dia), { ...SIN_SENSACIONES, ...cambios.sensaciones }],
    [claves.alimentos(c), CATALOGO],
    [claves.comidas(c), comidas],
    [claves.tandas(c), tandas],
    ...(['desayuno', 'almuerzo', 'merienda', 'cena', 'colacion'] as const).map(
      (m): [QueryKey, unknown] => [claves.recientesDe(c, m), recientes]
    ),
  ]
}
