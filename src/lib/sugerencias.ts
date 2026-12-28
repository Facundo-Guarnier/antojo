import type { TipoDeEvento } from '@/datos/eventos'
import { sumarDias } from '@/lib/dia'

/**
 * Lo que la app puede sugerir. Cada texto sale de `docs/evidencia.md`, con su fuente abierta y leída: una sugerencia que no
 * está ahí no se agrega, y cambiar un texto es cambiarlo en los dos lados.
 */
export interface Sugerencia {
  id: string
  texto: string
  /** Si se muestra el mismo día del evento o el anterior. */
  cuando: 'mismo-dia' | 'dia-anterior'
  para: readonly TipoDeEvento[]
  fuentes: readonly { titulo: string; url: string }[]
}

const pubmed = (id: number) => `https://pubmed.ncbi.nlm.nih.gov/${id}/`
const pmc = (id: number) => `https://pmc.ncbi.nlm.nih.gov/articles/PMC${id}/`

export const SUGERENCIAS: readonly Sugerencia[] = [
  {
    id: 'porcion-moderada',
    texto:
      'Si vas a cenar antes, por comodidad podés elegir una porción moderada, sin mucha fritura ni salsas pesadas, y dejar un rato para bajar la comida. No es para mejorar el deseo ni la respuesta sexual: no encontramos ninguna comida que lo haga en una noche.',
    cuando: 'mismo-dia',
    para: ['intimo'],
    fuentes: [
      { titulo: 'Fibra y vaciado del estómago', url: pubmed(7615267) },
      { titulo: 'Grasa, proteína y vaciado del estómago', url: pubmed(38220385) },
      { titulo: 'Calorías y vaciado del estómago', url: pubmed(28805239) },
    ],
  },
  {
    id: 'alcohol-poco',
    texto:
      'Si no tomás alcohol, no hace falta que empieces. Si tomás, mejor poco: en algunos estudios, en cantidad, bajó la respuesta física.',
    cuando: 'mismo-dia',
    para: ['intimo', 'cita'],
    fuentes: [
      { titulo: 'Alcohol y respuesta sexual en mujeres', url: pubmed(21439287) },
      { titulo: 'Alcohol y respuesta sexual en hombres', url: pmc(3164266) },
    ],
  },
  {
    id: 'ajo',
    texto:
      'Si te preocupa el aliento, hoy podés dejar afuera el ajo: parte del olor viene de la digestión y puede durar horas, así que cepillarte quizás no alcance. Si ya comiste, manzana cruda, lechuga cruda o menta fresca enseguida después pueden atenuarlo un poco.',
    cuando: 'mismo-dia',
    para: ['cita', 'intimo'],
    fuentes: [
      { titulo: 'De dónde viene el olor a ajo', url: pubmed(9950816) },
      { titulo: 'Manzana, lechuga y menta contra el olor a ajo', url: pubmed(27649517) },
    ],
  },
  {
    id: 'sin-estrenar',
    texto:
      'Hoy quizás no sea el día para estrenar comidas. Si en tus anotaciones algo coincidió con gases o hinchazón (por ejemplo legumbres, lácteos, golosinas sin azúcar o gaseosas), podés dejarlo para otro día; si nunca te cayó mal, no hace falta evitarlo.',
    cuando: 'mismo-dia',
    para: ['cita', 'reunion', 'intimo'],
    fuentes: [
      { titulo: 'Legumbres y gases', url: pmc(3228670) },
      {
        titulo: 'Alimentos y gases (NIDDK)',
        url: 'https://www.niddk.nih.gov/health-information/digestive-diseases/gas-digestive-tract/eating-diet-nutrition',
      },
    ],
  },
  {
    id: 'almuerzo-liviano',
    texto:
      'Si dormiste poco y tenés algo importante a la tarde, podés probar un almuerzo más liviano que de costumbre y ver cómo te cae. El bajón de la tarde puede aparecer igual.',
    cuando: 'mismo-dia',
    para: ['reunion'],
    fuentes: [{ titulo: 'Almuerzo pesado y sueño a la tarde', url: pubmed(22155490) }],
  },
  {
    id: 'antes-de-entrenar',
    texto:
      'Antes de entrenar, si vas a comer, elegí algo que ya sepas que te cae bien, con hidratos (arroz, pan, fruta) y poca grasa y fibra. Si vas a entrenar largo, mejor no llegues en ayunas.',
    cuando: 'mismo-dia',
    para: ['entrenamiento'],
    fuentes: [
      { titulo: 'Molestias digestivas en el ejercicio', url: pmc(4008808) },
      { titulo: 'Comer antes de entrenar', url: pubmed(29315892) },
    ],
  },
  {
    id: 'cafe-temprano',
    texto:
      'Si mañana necesitás estar bien, tomá el último café temprano. Con uno chico los estudios no coinciden en cuántas horas dejar, y mucha cafeína junta puede afectar el sueño incluso 12 horas después, aunque no lo notes.',
    cuando: 'dia-anterior',
    para: ['exigente', 'reunion'],
    fuentes: [
      { titulo: 'Dosis y horario de la cafeína', url: pmc(11985402) },
      { titulo: 'Cafeína y sueño: 24 estudios', url: pubmed(36870101) },
    ],
  },
  {
    id: 'noche-sin-alcohol',
    texto:
      'Si mañana es un día importante, esta noche conviene sin alcohol. Un par de copas ya alcanza para cambiar una parte del sueño.',
    cuando: 'dia-anterior',
    para: ['exigente', 'reunion'],
    fuentes: [{ titulo: 'Alcohol y sueño: 27 estudios', url: pubmed(39631226) }],
  },
]

/** Las de un tipo de evento, las del mismo día primero: para verlas al planificarlo. */
export function sugerenciasDelTipo(tipo: TipoDeEvento): Sugerencia[] {
  return SUGERENCIAS.filter((s) => s.para.includes(tipo)).sort(
    (a, b) => Number(a.cuando === 'dia-anterior') - Number(b.cuando === 'dia-anterior')
  )
}

/** Las que tocan un día, según los eventos de ese día y del siguiente. Sin repetir. */
export function sugerenciasDelDia(
  dia: string,
  eventos: readonly { dia: string; tipo: TipoDeEvento }[]
): Sugerencia[] {
  const siguiente = sumarDias(dia, 1)
  return SUGERENCIAS.filter(({ cuando, para }) =>
    eventos.some(
      (e) => e.dia === (cuando === 'mismo-dia' ? dia : siguiente) && para.includes(e.tipo)
    )
  )
}
