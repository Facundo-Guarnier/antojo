import { MOMENTOS, type Momento } from '@/datos/registros'
import { horaEnZona, instanteDelDia } from '@/lib/dia'

/** Para cargar algo de otro rato: es solo una propuesta, a la vista y editable. */
const HORA_HABITUAL: Record<Momento, string> = {
  desayuno: '09:00',
  almuerzo: '13:00',
  merienda: '17:00',
  cena: '21:00',
  colacion: '11:00',
}

/** El momento que se propone a una hora (`'HH:mm'`). Una colación puede ser a cualquier hora: se elige a mano. */
export function momentoPropuesto(hora: string): Momento {
  if (hora < '04:00') return 'cena'
  if (hora < '11:00') return 'desayuno'
  if (hora < '16:00') return 'almuerzo'
  if (hora < '19:30') return 'merienda'
  return 'cena'
}

export const leerMomento = (texto: string): Momento | null =>
  MOMENTOS.find((m) => m === texto) ?? null

interface Elegido {
  /** El día lógico al que va lo que se registra. */
  dia: string
  zona: string
  /** Si `dia` es el de ahora. */
  esHoy: boolean
  /** De cuándo es la propuesta: el instante en que se abrió la hoja. Con el reloj vivo cambiaría sola. */
  referencia: Date
  /** El reloj: para no aceptar una hora que todavía no pasó. */
  ahora: Date
  /** `null` mientras no se tocó. */
  momento: Momento | null
  /** `null` mientras no se tocó. Vacía si se borró. */
  hora: string | null
}

export interface Cuando {
  momento: Momento
  hora: string
  /** Falta si la hora no sirve. */
  comido_en?: string
  error?: string
}

/** El instante de una hora escrita en el campo, o por qué no sirve. */
export function leerHora(
  dia: string,
  hora: string,
  zona: string,
  ahora: Date
): { comido_en?: string; error?: string } {
  if (!hora) return { error: 'Poné la hora.' }
  const instante = instanteDelDia(dia, hora, zona)
  if (instante > ahora) {
    return {
      error:
        hora < '04:00'
          ? 'Todavía no pasó: la madrugada es del día anterior.'
          : 'Esa hora todavía no pasó.',
    }
  }
  return { comido_en: instante.toISOString() }
}

/** Momento y hora con lo que se eligió, y una propuesta para lo que no. */
export function resolverCuando(elegidos: Elegido): Cuando {
  const { dia, zona, esHoy, referencia, ahora, momento, hora } = elegidos
  if (hora !== null) {
    return {
      momento: momento ?? momentoPropuesto(hora || horaEnZona(referencia, zona)),
      hora,
      ...leerHora(dia, hora, zona, ahora),
    }
  }
  const actual = horaEnZona(referencia, zona)
  const deEstaHora = momentoPropuesto(actual)
  const elegido = momento ?? deEstaHora
  const habitual = instanteDelDia(dia, HORA_HABITUAL[elegido], zona)
  // Hoy vale la hora en que se abrió, salvo que se elija un momento que ya pasó: el desayuno anotado a la tarde.
  if (esHoy && (elegido === deEstaHora || elegido === 'colacion' || habitual > referencia)) {
    return { momento: elegido, hora: actual, comido_en: referencia.toISOString() }
  }
  return { momento: elegido, hora: HORA_HABITUAL[elegido], comido_en: habitual.toISOString() }
}
