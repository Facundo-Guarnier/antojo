import type { Evento, TipoDeEvento } from '@/datos/eventos'
import type { Planeada } from '@/datos/plan'

/** Todo inventado. */
export function eventoDeEjemplo(
  id: string,
  dia: string,
  tipo: TipoDeEvento,
  cambios: Partial<Evento> = {}
): Evento {
  return {
    id,
    dia,
    tipo,
    hora: null,
    nombre: null,
    criterios: [],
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

export function planeadaDeEjemplo(
  id: string,
  dia: string,
  nombre: string,
  cambios: Partial<Planeada> = {}
): Planeada {
  return {
    id,
    dia,
    nombre,
    momento: 'cena',
    comida_id: null,
    comida: null,
    porciones: 1,
    tanda_id: null,
    tanda: null,
    tamano: null,
    kcal: null,
    evento_id: null,
    salteada: false,
    registro: null,
    ...cambios,
  }
}
