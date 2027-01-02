import type { QueryKey } from '@tanstack/react-query'
import { claves } from '@/datos/claves'
import type { Comida } from '@/datos/comidas'
import type { Evento } from '@/datos/eventos'
import type { Objetivo } from '@/datos/objetivos'
import type { Planeada } from '@/datos/plan'
import type { Momento } from '@/datos/registros'
import type { Tanda } from '@/datos/tandas'
import { sumarDias } from '@/lib/dia'
import { lunesDe } from '@/lib/semana'
import { COMIDAS, OBJETIVO } from '../hoy/_ejemplos'

/** Todo inventado. */
export function planeadaDeEjemplo(
  id: string,
  dia: string,
  momento: Momento,
  cambios: Partial<Planeada> = {}
): Planeada {
  const { comida = null } = cambios
  return {
    id,
    dia,
    momento,
    nombre: comida?.nombre ?? 'Pizza en lo de un amigo',
    comida_id: comida?.id ?? null,
    porciones: 1,
    tanda_id: cambios.tanda?.id ?? null,
    tanda: null,
    tamano: null,
    kcal: null,
    evento_id: null,
    salteada: false,
    registro: null,
    ...cambios,
    comida,
  }
}

export function eventoDeEjemplo(id: string, dia: string, cambios: Partial<Evento> = {}): Evento {
  return {
    id,
    dia,
    hora: '21:00',
    tipo: 'intimo',
    nombre: 'Nombre reservado',
    criterios: ['criterio reservado'],
    salio: null,
    energia: null,
    digestion: null,
    deseo: null,
    encuentro: null,
    comentario: null,
    sin_respuesta: false,
    ...cambios,
  }
}

const [TOSTADA, ARROZ, TORTILLA] = COMIDAS

/** Una semana con todos los estados: lo que ya pasó, hoy y lo que viene. */
export function planDe(lunes: string): Planeada[] {
  const dia = (n: number) => sumarDias(lunes, n)
  const registro = (nombre: string, comida_id: string | null) => ({
    id: `r-${nombre}`,
    nombre,
    comida_id,
    dia: dia(0),
  })
  return [
    planeadaDeEjemplo('p-comida', dia(0), 'almuerzo', {
      comida: ARROZ,
      registro: registro(ARROZ.nombre, ARROZ.id),
    }),
    planeadaDeEjemplo('p-otra', dia(0), 'cena', {
      comida: TORTILLA,
      registro: registro('Empanadas inventadas', null),
    }),
    planeadaDeEjemplo('p-sin', dia(0), 'colacion', { nombre: 'Fruta', kcal: 80 }),
    planeadaDeEjemplo('p-salteada', dia(1), 'desayuno', { comida: TOSTADA, salteada: true }),
    planeadaDeEjemplo('p-hoy', dia(1), 'almuerzo', {
      nombre: 'Guiso inventado de la abuela, el que lleva de todo un poco',
      tamano: 'grande',
      kcal: 612.345,
    }),
    planeadaDeEjemplo('p-cena', dia(1), 'cena', { comida: TORTILLA, evento_id: 'e-1' }),
    planeadaDeEjemplo('p-futura', dia(3), 'cena', {}),
    planeadaDeEjemplo('p-futura-2', dia(3), 'cena', { comida: ARROZ }),
  ]
}

interface Cambios {
  plan?: Planeada[]
  eventos?: Evento[]
  ocultar?: boolean
  objetivos?: Objetivo[]
  comidas?: Comida[]
  tandas?: Tanda[]
}

export const eventosDe = (lunes: string): Evento[] => [
  eventoDeEjemplo('e-1', sumarDias(lunes, 1)),
  eventoDeEjemplo('e-2', sumarDias(lunes, 4), { tipo: 'reunion', nombre: 'Reunión inventada' }),
]

/** Todas las consultas de la pantalla para la semana de un día, listas para sembrar. */
export function datosDeSemana(dia: string, cambios: Cambios = {}): [QueryKey, unknown][] {
  const c = 'u1'
  const lunes = lunesDe(dia)
  const domingo = sumarDias(lunes, 6)
  const {
    plan = planDe(lunes),
    eventos = eventosDe(lunes),
    ocultar = false,
    objetivos = [OBJETIVO],
    comidas = COMIDAS,
    tandas = [],
  } = cambios
  return [
    [claves.planEntre(c, lunes, domingo), plan],
    [claves.eventosEntre(c, lunes, domingo), eventos],
    [
      claves.preferencias(c),
      { ocultar_numeros: ocultar, consentimiento_version: 2, consentimiento_en: null },
    ],
    [claves.objetivos(c), objetivos],
    [claves.comidas(c), comidas],
    [claves.tandas(c), tandas],
  ]
}
