import type { Story } from '@ladle/react'
import type { ReactNode } from 'react'
import { claves } from '@/datos/claves'
import { diaDeHoy, sumarDias } from '@/lib/dia'
import { lunesDe } from '@/lib/semana'
import Semana from '@/paginas/Semana'
import { HojaDeCambiar } from '@/paginas/semana/HojaDeCambiar'
import { HojaDeCopiar } from '@/paginas/semana/HojaDeCopiar'
import { HojaDeMover } from '@/paginas/semana/HojaDeMover'
import { HojaDePlanear } from '@/paginas/semana/HojaDePlanear'
import { PantallaEnElShell } from '../_mocks/pantalla'
import { COMIDAS, RECETA, tandaDeEjemplo, tandaPlaneada } from '../hoy/_ejemplos'
import { datosDeSemana, planDe, planeadaDeEjemplo } from './_ejemplos'

/** La semana y sus hojas. Los datos son inventados y no se guarda nada. */
export default { title: 'Páginas / Semana' }

const HOY = diaDeHoy()
const LUNES = lunesDe(HOY)
const DOMINGO = sumarDias(LUNES, 6)
const PLAN = claves.planEntre('u1', LUNES, DOMINGO)
const EVENTOS = claves.eventosEntre('u1', LUNES, DOMINGO)

const DATOS = datosDeSemana(HOY)
const sin = (...quitar: (readonly unknown[])[]) =>
  DATOS.filter(([clave]) => !quitar.some((q) => JSON.stringify(q) === JSON.stringify(clave)))

const comun = { pantallas: [{ path: '/semana', element: <Semana /> }], ruta: '/semana' }

export const Cargando: Story = () => (
  <PantallaEnElShell {...comun} datos={sin(PLAN, EVENTOS)} cargando={[PLAN, EVENTOS]} />
)
export const ConError: Story = () => (
  <PantallaEnElShell {...comun} datos={sin(PLAN)} conError={[PLAN]} />
)
export const Vacia: Story = () => (
  <PantallaEnElShell {...comun} datos={datosDeSemana(HOY, { plan: [], eventos: [] })} />
)
export const ConDatos: Story = () => <PantallaEnElShell {...comun} datos={DATOS} />
export const SinEventos: Story = () => (
  <PantallaEnElShell {...comun} datos={sin(EVENTOS)} conError={[EVENTOS]} />
)
export const NumerosOcultos: Story = () => (
  <PantallaEnElShell {...comun} datos={datosDeSemana(HOY, { ocultar: true })} />
)

const [, , , , A_OJO, HABITUAL] = planDe(LUNES)
const conHoja = (hoja: ReactNode) => [{ path: '/semana', element: hoja }]

export const HojaPlanear: Story = () => (
  <PantallaEnElShell
    {...comun}
    pantallas={conHoja(<HojaDePlanear dia={HOY} momento="almuerzo" origen={null} />)}
    datos={DATOS}
  />
)
export const HojaPlanearSinHabituales: Story = () => (
  <PantallaEnElShell
    {...comun}
    pantallas={conHoja(<HojaDePlanear dia={HOY} origen={null} />)}
    datos={datosDeSemana(HOY, { comidas: [] })}
  />
)
const DE_LA_TANDA = planeadaDeEjemplo('p-tanda', HOY, 'cena', {
  comida: RECETA,
  tanda: tandaPlaneada(HOY),
  porciones: 2,
})
const CON_SOBRA = datosDeSemana(HOY, {
  comidas: [...COMIDAS, RECETA],
  tandas: [tandaDeEjemplo(HOY)],
  plan: [DE_LA_TANDA, planeadaDeEjemplo('p-receta', HOY, 'almuerzo', { comida: RECETA })],
})
export const ConRecetasYSobras: Story = () => <PantallaEnElShell {...comun} datos={CON_SOBRA} />
export const HojaCambiarUnaSobra: Story = () => (
  <PantallaEnElShell
    {...comun}
    pantallas={conHoja(<HojaDeCambiar planeada={DE_LA_TANDA} origen={null} />)}
    datos={CON_SOBRA}
  />
)
export const HojaCambiar: Story = () => (
  <PantallaEnElShell
    {...comun}
    pantallas={conHoja(<HojaDeCambiar planeada={A_OJO} origen={null} />)}
    datos={DATOS}
  />
)
export const HojaCopiar: Story = () => (
  <PantallaEnElShell
    {...comun}
    pantallas={conHoja(<HojaDeCopiar planeada={HABITUAL} origen={null} />)}
    datos={DATOS}
  />
)
export const HojaMover: Story = () => (
  <PantallaEnElShell
    {...comun}
    pantallas={conHoja(<HojaDeMover planeada={HABITUAL} origen={null} />)}
    datos={DATOS}
  />
)
