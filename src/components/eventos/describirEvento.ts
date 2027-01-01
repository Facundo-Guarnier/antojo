import { tieneResultado, yaPaso, type Evento, type TipoDeEvento } from '@/datos/eventos'
import { sumarDias } from '@/lib/dia'
import { conMayuscula, fechaLarga } from '@/paginas/hoy/diaDeLaVista'

/** Solo para las pantallas del evento: en cualquier otra se ve `MARCA_DEL_EVENTO`. */
export const ETIQUETA_DEL_TIPO: Record<TipoDeEvento, string> = {
  cita: 'Cita',
  intimo: 'Noche íntima',
  reunion: 'Reunión',
  entrenamiento: 'Entrenamiento',
  exigente: 'Día exigente',
  otro: 'Otro',
}

/** Lo único que se muestra de un evento fuera de sus pantallas, igual para todos los tipos. */
export const MARCA_DEL_EVENTO = 'Evento'

/** «Evento», o «Evento 2» si ese día hay más de uno: dos enlaces con el mismo nombre no se distinguen. */
export function marcaDelEvento(
  evento: Pick<Evento, 'id' | 'dia'>,
  todos: readonly Pick<Evento, 'id' | 'dia'>[]
): string {
  const delDia = todos.filter((e) => e.dia === evento.dia)
  return delDia.length > 1
    ? `${MARCA_DEL_EVENTO} ${delDia.findIndex((e) => e.id === evento.id) + 1}`
    : MARCA_DEL_EVENTO
}

export function tituloDelEvento({ nombre, tipo }: Pick<Evento, 'nombre' | 'tipo'>): string {
  return nombre ?? (tipo === 'otro' ? MARCA_DEL_EVENTO : ETIQUETA_DEL_TIPO[tipo])
}

export const esDeMadrugada = (hora: string) => hora < '04:00'

/** El día y la hora, y de qué día es la madrugada si la hora es de antes de las 04:00. */
export function cuandoEs({ dia, hora }: Pick<Evento, 'dia' | 'hora'>, hoy: string): string {
  const fecha = conMayuscula(fechaLarga(dia, hoy))
  if (!hora) return fecha
  if (!esDeMadrugada(hora)) return `${fecha} · ${hora}`
  return `${fecha} · ${hora}, ya en la madrugada del ${fechaLarga(sumarDias(dia, 1), hoy)}`
}

/** Cuántos días para atrás se pregunta cómo salió. */
export const DIAS_PARA_PREGUNTAR = 7

export function faltaPreguntar(
  evento: Evento,
  momento: { hoy: string; ahora: Date; zona: string }
): boolean {
  return (
    evento.dia >= sumarDias(momento.hoy, -DIAS_PARA_PREGUNTAR) &&
    yaPaso(evento, momento) &&
    !evento.sin_respuesta &&
    !tieneResultado(evento)
  )
}

/** A dónde se vuelve desde un evento: Hoy no muestra días que no llegaron. */
export function pantallaDelDia(dia: string, hoy: string): string {
  if (dia > hoy) return `/semana?desde=${dia}`
  return dia === hoy ? '/' : `/?dia=${dia}`
}
