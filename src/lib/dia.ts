import { aFechaISO, parsearFecha } from '@/lib/fechas'

/** El día de Antojo corta a las 04:00 del reloj local: lo de las 03:59 es del día anterior. */
export const HORA_DE_CORTE = 4

const UNA_HORA = 3_600_000

const relojes = new Map<string, Intl.DateTimeFormat>()

function relojDe(zona: string): Intl.DateTimeFormat {
  let reloj = relojes.get(zona)
  if (!reloj) {
    reloj = new Intl.DateTimeFormat('en-US', {
      timeZone: zona,
      calendar: 'gregory',
      numberingSystem: 'latn',
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    })
    relojes.set(zona, reloj)
  }
  return reloj
}

/** Lo que marca el reloj de `zona`, como si esos números fueran UTC: se puede restar sin que lo corra un cambio de hora. */
function relojLocal(instante: Date, zona: string): number {
  const p: Record<string, number> = {}
  for (const { type, value } of relojDe(zona).formatToParts(instante)) p[type] = Number(value)
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)
}

/** La zona IANA del dispositivo, como la espera `registros.zona`. */
export function zonaDelDispositivo(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}

/** El día (`'YYYY-MM-DD'`) al que pertenece un instante. Da lo mismo que `antojo.dia_logico()`. */
export function diaLogico(instante: Date, zona: string): string {
  return new Date(relojLocal(instante, zona) - HORA_DE_CORTE * UNA_HORA).toISOString().slice(0, 10)
}

/** El día que se está viviendo. A las 02:00 todavía es el de ayer. */
export function diaDeHoy(zona = zonaDelDispositivo(), ahora = new Date()): string {
  return diaLogico(ahora, zona)
}

/** `'HH:mm'` de un instante en su zona: para un `<input type="time">`. */
export function horaEnZona(instante: Date, zona: string): string {
  return new Date(relojLocal(instante, zona)).toISOString().slice(11, 16)
}

/** El día que está `cantidad` días después (o antes, si es negativa). */
export function sumarDias(dia: string, cantidad: number): string {
  const fecha = parsearFecha(dia)
  if (!fecha) throw new RangeError('Fecha inválida')
  fecha.setDate(fecha.getDate() + cantidad)
  return aFechaISO(fecha)
}

/**
 * El instante en que el reloj de `zona` marca `hora` (`'HH:mm'`) dentro de un día lógico: la inversa de `diaLogico`.
 * La 01:30 del día 10 ocurre en la madrugada del 11. Una hora que el cambio de horario saltea cae una hora corrida.
 */
export function instanteDelDia(dia: string, hora: string, zona: string): Date {
  const partes = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hora)
  if (!partes) throw new RangeError('Hora inválida')
  const horas = Number(partes[1])
  const [anio, mes, numero] = sumarDias(dia, horas < HORA_DE_CORTE ? 1 : 0)
    .split('-')
    .map(Number)
  const reloj = Date.UTC(anio, mes - 1, numero, horas, Number(partes[2]))
  // Dos pasadas: la primera puede medir la diferencia con UTC del otro lado de un cambio de horario.
  let instante = reloj
  for (let i = 0; i < 2; i++) {
    instante = reloj - (relojLocal(new Date(instante), zona) - instante)
  }
  return new Date(instante)
}
