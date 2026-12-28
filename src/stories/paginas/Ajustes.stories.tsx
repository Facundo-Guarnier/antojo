import type { Story } from '@ladle/react'
import type { QueryKey } from '@tanstack/react-query'
import type { RouteObject } from 'react-router-dom'
import { claves } from '@/datos/claves'
import type { Objetivo } from '@/datos/objetivos'
import Ajustes from '@/paginas/Ajustes'
import { DialogoBorrarTodo } from '@/paginas/ajustes/DialogoBorrarTodo'
import PaginaDeObjetivos from '@/paginas/ajustes/PaginaDeObjetivos'
import { PantallaEnElShell } from '../_mocks/pantalla'
import { datosDeIA } from '../ia/_ejemplos'

/** Valores inventados: no son una recomendación. */
export default { title: 'Páginas / Ajustes' }

const PANTALLAS: RouteObject[] = [
  { path: '/ajustes', element: <Ajustes /> },
  { path: '/ajustes/objetivos', element: <PaginaDeObjetivos /> },
  { path: '/borrar', element: <DialogoBorrarTodo abierto onCerrar={() => {}} /> },
]
const PREFERENCIAS = {
  ocultar_numeros: false,
  consentimiento_version: 2,
  consentimiento_en: '2026-03-10T12:00:00Z',
}
const sinValores = {
  kcal: null,
  proteinas_g: null,
  carbohidratos_g: null,
  grasas_g: null,
  fibra_g: null,
}
const OBJETIVOS: Objetivo[] = [
  { ...sinValores, id: 'o3', vigente_desde: '2099-01-01', fibra_g: 30 },
  { ...sinValores, id: 'o2', vigente_desde: '2026-03-10', kcal: 1234, fibra_g: 22.5 },
  { ...sinValores, id: 'o1', vigente_desde: '2026-01-05' },
]
const CON_PREFERENCIAS: [QueryKey, unknown] = [claves.preferencias('u1'), PREFERENCIAS]
const CON_OBJETIVOS: [QueryKey, unknown] = [claves.objetivos('u1'), OBJETIVOS]
const TODO = [CON_PREFERENCIAS, CON_OBJETIVOS, ...datosDeIA()]
const CONSULTAS = [claves.preferencias('u1'), claves.objetivos('u1')]

export const ConDatos: Story = () => (
  <PantallaEnElShell pantallas={PANTALLAS} ruta="/ajustes" datos={TODO} />
)
export const NumerosOcultos: Story = () => (
  <PantallaEnElShell
    pantallas={PANTALLAS}
    ruta="/ajustes"
    datos={[[claves.preferencias('u1'), { ...PREFERENCIAS, ocultar_numeros: true }], CON_OBJETIVOS]}
  />
)
export const SinObjetivos: Story = () => (
  <PantallaEnElShell
    pantallas={PANTALLAS}
    ruta="/ajustes"
    datos={[CON_PREFERENCIAS, [claves.objetivos('u1'), []]]}
  />
)
export const Cargando: Story = () => (
  <PantallaEnElShell pantallas={PANTALLAS} ruta="/ajustes" cargando={CONSULTAS} />
)
export const ConError: Story = () => (
  <PantallaEnElShell pantallas={PANTALLAS} ruta="/ajustes" conError={CONSULTAS} />
)
export const BorrarTodo: Story = () => (
  <PantallaEnElShell pantallas={PANTALLAS} ruta="/borrar" datos={TODO} />
)
export const Objetivos: Story = () => (
  <PantallaEnElShell pantallas={PANTALLAS} ruta="/ajustes/objetivos" datos={TODO} />
)
export const ObjetivosParaCorregir: Story = () => (
  <PantallaEnElShell
    pantallas={PANTALLAS}
    ruta="/ajustes/objetivos?desde=2026-03-10"
    datos={TODO}
  />
)
export const ObjetivosVacia: Story = () => (
  <PantallaEnElShell
    pantallas={PANTALLAS}
    ruta="/ajustes/objetivos"
    datos={[CON_PREFERENCIAS, [claves.objetivos('u1'), []]]}
  />
)
export const ObjetivosCargando: Story = () => (
  <PantallaEnElShell pantallas={PANTALLAS} ruta="/ajustes/objetivos" cargando={CONSULTAS} />
)
export const ObjetivosConError: Story = () => (
  <PantallaEnElShell pantallas={PANTALLAS} ruta="/ajustes/objetivos" conError={CONSULTAS} />
)
