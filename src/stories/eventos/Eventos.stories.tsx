import type { Story } from '@ladle/react'
import type { QueryKey } from '@tanstack/react-query'
import type { RouteObject } from 'react-router-dom'
import { EventosDelDia } from '@/components/eventos/EventosDelDia'
import { PaginaAntojo } from '@/components/shell/PaginaAntojo'
import { claves } from '@/datos/claves'
import type { Evento } from '@/datos/eventos'
import { diaDeHoy, sumarDias } from '@/lib/dia'
import PaginaDeEvento from '@/paginas/eventos/PaginaDeEvento'
import PaginaEditarEvento from '@/paginas/eventos/PaginaEditarEvento'
import { PantallaEnElShell } from '../_mocks/pantalla'
import { datosDeHoy } from '../hoy/_ejemplos'
import { eventoDeEjemplo, planeadaDeEjemplo } from './_ejemplos'

/** Las pantallas de un evento y lo que se ve de ellos en Hoy. Los datos son inventados y no se guarda nada. */
export default { title: 'Páginas / Eventos' }

const HOY = diaDeHoy()
const AYER = sumarDias(HOY, -1)
const MANANA = sumarDias(HOY, 1)

const EnHoy = () => (
  <PaginaAntojo title="Hoy" tituloDeLaPestana="Hoy">
    <EventosDelDia dia={HOY} hoy={HOY} />
  </PaginaAntojo>
)
const PANTALLAS: RouteObject[] = [
  { path: '/', element: <EnHoy /> },
  { path: '/eventos/nuevo', element: <PaginaEditarEvento /> },
  { path: '/eventos/:id', element: <PaginaDeEvento /> },
  { path: '/eventos/:id/editar', element: <PaginaEditarEvento /> },
]

const FUTURO = eventoDeEjemplo('futuro', MANANA, 'cita', {
  nombre: 'Cena en un lugar inventado',
  hora: '21:00',
  criterios: ['liviano', 'sin ajo', '2 horas antes'],
})
const PASADO = eventoDeEjemplo('pasado', AYER, 'intimo', { hora: '01:30', salio: 4, energia: 3 })
const SIN_RESPUESTA = eventoDeEjemplo('callado', AYER, 'reunion', { sin_respuesta: true })
const EVENTOS = [
  eventoDeEjemplo('viejo', sumarDias(HOY, -2), 'exigente'),
  eventoDeEjemplo('hoy-1', HOY, 'reunion'),
  eventoDeEjemplo('hoy-2', HOY, 'cita', { hora: '23:30' }),
  FUTURO,
]
const DE_LA_SEMANA = claves.eventosEntre('u1', sumarDias(HOY, -7), MANANA)
const CRITERIOS = claves.criterios('u1')

const comun: [QueryKey, unknown][] = [
  ...datosDeHoy(HOY),
  ...datosDeHoy(AYER),
  [DE_LA_SEMANA, EVENTOS],
  [CRITERIOS, [{ criterios: ['liviano', 'sin ajo', 'con bastante agua'] }]],
  [
    claves.planEntre('u1', MANANA, MANANA),
    [
      planeadaDeEjemplo('p1', MANANA, 'Tortilla de papa', { evento_id: 'futuro' }),
      planeadaDeEjemplo('p2', MANANA, 'Arroz con bife', { momento: 'almuerzo' }),
    ],
  ],
  [claves.planEntre('u1', AYER, AYER), []],
]
const de = (evento: Evento): [QueryKey, unknown] => [claves.evento('u1', evento.id), evento]
const sin = (clave: QueryKey) =>
  comun.filter(([otra]) => JSON.stringify(otra) !== JSON.stringify(clave))

const abrir =
  (
    ruta: string,
    datos = comun,
    resto: { cargando?: QueryKey[]; conError?: QueryKey[] } = {}
  ): Story =>
  () => <PantallaEnElShell pantallas={PANTALLAS} ruta={ruta} datos={datos} {...resto} />

export const EnElDia = abrir('/')
export const EnElDiaVacio = abrir('/', [...sin(DE_LA_SEMANA), [DE_LA_SEMANA, []]])
export const EnElDiaCargando = abrir('/', sin(DE_LA_SEMANA), { cargando: [DE_LA_SEMANA] })
export const EnElDiaConError = abrir('/', sin(DE_LA_SEMANA), { conError: [DE_LA_SEMANA] })

export const PorVenir = abrir('/eventos/futuro', [...comun, de(FUTURO)])
export const YaPaso = abrir('/eventos/pasado', [...comun, de(PASADO)])
export const SinRespuesta = abrir('/eventos/callado', [...comun, de(SIN_RESPUESTA)])
export const EventoCargando = abrir('/eventos/x', comun, { cargando: [claves.evento('u1', 'x')] })
export const EventoConError = abrir('/eventos/x', comun, { conError: [claves.evento('u1', 'x')] })

export const Nuevo = abrir('/eventos/nuevo')
export const NuevoSinCriteriosUsados = abrir('/eventos/nuevo', [...sin(CRITERIOS), [CRITERIOS, []]])
export const Editar = abrir('/eventos/futuro/editar', [...comun, de(FUTURO)])
