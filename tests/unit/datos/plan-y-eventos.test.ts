import { describe, expect, it } from 'vitest'
import { criteriosUsados, tieneResultado, yaPaso, type Evento } from '@/datos/eventos'
import {
  copiaDe,
  entradaDesdePlan,
  estadoDe,
  fueOtraCosa,
  totalesDelPlan,
  type Planeada,
} from '@/datos/plan'
import { planeadaDeEjemplo } from '@/stories/semana/_ejemplos'
import { COMIDAS } from '@/stories/hoy/_ejemplos'

const HOY = '2026-03-10'
const AYER = '2026-03-09'
const ARROZ = COMIDAS[1]
const planeada = (cambios: Partial<Planeada> = {}, dia = HOY) =>
  planeadaDeEjemplo('p1', dia, 'cena', cambios)
const registro = (cambios: Partial<NonNullable<Planeada['registro']>> = {}) => ({
  id: 'r1',
  nombre: 'Pizza en lo de un amigo',
  comida_id: null,
  dia: HOY,
  ...cambios,
})

describe('estadoDe', () => {
  it.each([
    ['hoy, sin respuesta', planeada(), 'planeada'],
    ['mañana', planeada({}, '2026-03-11'), 'planeada'],
    ['ayer, sin respuesta', planeada({}, AYER), 'sin-registrar'],
    ['ayer, salteada', planeada({ salteada: true }, AYER), 'salteada'],
    ['con registro', planeada({ registro: registro() }, AYER), 'comida'],
    ['con registro manda lo comido', planeada({ registro: registro(), salteada: true }), 'comida'],
  ])('%s', (_caso, p, estado) => {
    expect(estadoDe(p, HOY)).toBe(estado)
  })
})

describe('fueOtraCosa', () => {
  it('sin registro, no', () => {
    expect(fueOtraCosa(planeada())).toBe(false)
  })
  it('una a ojo se compara por el nombre', () => {
    expect(fueOtraCosa(planeada({ registro: registro() }))).toBe(false)
    expect(fueOtraCosa(planeada({ registro: registro({ nombre: 'Sopa' }) }))).toBe(true)
  })
  it('una habitual se compara por cuál es, aunque después cambie de nombre', () => {
    const con = (comida_id: string | null) =>
      planeada({ comida: ARROZ, registro: registro({ nombre: 'Otro nombre', comida_id }) })
    expect(fueOtraCosa(con(ARROZ.id))).toBe(false)
    expect(fueOtraCosa(con(COMIDAS[0].id))).toBe(true)
    expect(fueOtraCosa(con(null))).toBe(true)
  })
})

describe('totalesDelPlan', () => {
  it('suma lo que se sabe y marca parcial lo que no', () => {
    const { kcal, proteinas_g } = totalesDelPlan([planeada({ kcal: 300 }), planeada()])
    expect(kcal).toEqual({ valor: 300, parcial: true, sinDato: 1 })
    expect(proteinas_g.valor).toBeNull()
  })
  it('sin ningún dato queda vacío, no en cero', () => {
    expect(totalesDelPlan([planeada()]).kcal.valor).toBeNull()
  })
  it('lo salteado no suma ni lo vuelve parcial', () => {
    const { kcal } = totalesDelPlan([planeada({ kcal: 300 }), planeada({ salteada: true })])
    expect(kcal).toEqual({ valor: 300, parcial: false, sinDato: 0 })
  })
  it('una habitual suma sus ingredientes', () => {
    const { proteinas_g } = totalesDelPlan([planeada({ comida: ARROZ })])
    expect(proteinas_g.valor).toBeGreaterThan(0)
  })
})

describe('de una planeada', () => {
  it('la copia no se lleva ni el evento, ni el salteo, ni el registro', () => {
    const original = planeada({
      kcal: 300,
      evento_id: 'e1',
      salteada: true,
      registro: registro(),
    })
    expect(copiaDe(original, { dia: '2026-03-17' })).toEqual({
      dia: '2026-03-17',
      momento: 'cena',
      nombre: original.nombre,
      comida_id: null,
      porciones: 1,
      tamano: null,
      kcal: 300,
    })
  })
  it('el registro sale atado a ella', () => {
    expect(entradaDesdePlan(planeada({ kcal: 300 }))).toMatchObject({
      tipo: 'estimacion',
      kcal: 300,
      plan_id: 'p1',
    })
    const habitual = entradaDesdePlan(planeada({ comida: ARROZ }))
    expect(habitual).toMatchObject({ tipo: 'detallado', comida_id: ARROZ.id, plan_id: 'p1' })
    expect(habitual).toHaveProperty('items.length', ARROZ.ingredientes.length)
  })
})

describe('yaPaso', () => {
  const zona = 'America/Argentina/Buenos_Aires'
  const a = (hora: string, dia = '2026-03-10') => new Date(`${dia}T${hora}:00-03:00`)
  const paso = (evento: Pick<Evento, 'dia' | 'hora'>, ahora: Date) =>
    yaPaso(evento, { hoy: HOY, ahora, zona })

  it('dos horas después de la hora, no antes', () => {
    const evento = { dia: HOY, hora: '20:00' }
    expect(paso(evento, a('21:59'))).toBe(false)
    expect(paso(evento, a('22:00'))).toBe(true)
  })
  it('uno de madrugada es de la noche en que termina el día', () => {
    const evento = { dia: HOY, hora: '01:00' }
    expect(paso(evento, a('14:00'))).toBe(false)
    expect(paso(evento, a('03:00', '2026-03-11'))).toBe(true)
  })
  it('uno cerca de las 04:00 también espera las dos horas, aunque el día ya haya cambiado', () => {
    const evento = { dia: AYER, hora: '03:30' }
    expect(paso(evento, a('04:00'))).toBe(false)
    expect(paso(evento, a('05:29'))).toBe(false)
    expect(paso(evento, a('05:30'))).toBe(true)
  })
  it('sin hora, recién al día siguiente', () => {
    expect(paso({ dia: HOY, hora: null }, a('23:59'))).toBe(false)
    expect(paso({ dia: AYER, hora: null }, a('05:00'))).toBe(true)
  })
  it('uno que no llegó, no', () => {
    expect(paso({ dia: '2026-03-11', hora: '05:00' }, a('23:59'))).toBe(false)
  })
})

describe('de los eventos', () => {
  it('criteriosUsados junta los iguales, primero los más usados', () => {
    const lista = [['Sin ajo', 'liviano'], ['sin ajo'], ['temprano']].map((criterios) => ({
      criterios,
    }))
    expect(criteriosUsados(lista)).toEqual(['Sin ajo', 'liviano', 'temprano'])
    expect(criteriosUsados([])).toEqual([])
  })
  it('tieneResultado con cualquier respuesta, también solo un comentario', () => {
    const nada = {
      salio: null,
      energia: null,
      digestion: null,
      deseo: null,
      encuentro: null,
      comentario: null,
    }
    expect(tieneResultado(nada)).toBe(false)
    expect(tieneResultado({ ...nada, comentario: 'Bien' })).toBe(true)
    expect(tieneResultado({ ...nada, deseo: 1 })).toBe(true)
  })
})
