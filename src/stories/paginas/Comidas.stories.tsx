import type { Story } from '@ladle/react'
import type { QueryKey } from '@tanstack/react-query'
import type { RouteObject } from 'react-router-dom'
import { claves } from '@/datos/claves'
import Comidas from '@/paginas/Comidas'
import PaginaDeAlimento from '@/paginas/comidas/alimentos/PaginaDeAlimento'
import PaginaEditarAlimento from '@/paginas/comidas/alimentos/PaginaEditarAlimento'
import PaginaDeComida from '@/paginas/comidas/habituales/PaginaDeComida'
import { PantallaEnElShell } from '../_mocks/pantalla'
import { diaDeHoy, sumarDias } from '@/lib/dia'
import { tandaDeEjemplo } from '../hoy/_ejemplos'
import {
  ALIMENTO_ARCHIVADO,
  ALIMENTOS,
  COMIDA_ARCHIVADA,
  COMIDAS,
  RECETA,
} from './_comidasDeEjemplo'

/** Habituales y alimentos, con su detalle y sus formularios. Se puede navegar; nada se guarda. */
export default { title: 'Páginas / Comidas' }

const PANTALLAS: RouteObject[] = [
  { path: '/comidas', element: <Comidas /> },
  { path: '/comidas/nueva', element: <PaginaDeComida /> },
  { path: '/comidas/:id', element: <PaginaDeComida /> },
  { path: '/comidas/alimentos/nuevo', element: <PaginaEditarAlimento /> },
  { path: '/comidas/alimentos/:id', element: <PaginaDeAlimento /> },
  { path: '/comidas/alimentos/:id/editar', element: <PaginaEditarAlimento /> },
]
const PREFERENCIAS = {
  ocultar_numeros: false,
  consentimiento_version: 2,
  consentimiento_en: '2026-03-10T12:00:00Z',
}
const COMIDAS_CARGADAS: [QueryKey, unknown] = [claves.comidas('u1'), COMIDAS]
const ALIMENTOS_CARGADOS: [QueryKey, unknown] = [claves.alimentos('u1'), ALIMENTOS]
const CON_NUMEROS: [QueryKey, unknown] = [claves.preferencias('u1'), PREFERENCIAS]
const SIN_NUMEROS: [QueryKey, unknown] = [
  claves.preferencias('u1'),
  { ...PREFERENCIAS, ocultar_numeros: true },
]
const TODO = [COMIDAS_CARGADAS, ALIMENTOS_CARGADOS, CON_NUMEROS]
const ALIMENTOS_EN_RUTA = '/comidas?pestana=alimentos'

export const Habituales: Story = () => (
  <PantallaEnElShell pantallas={PANTALLAS} ruta="/comidas" datos={TODO} />
)
export const HabitualesSinNumeros: Story = () => (
  <PantallaEnElShell
    pantallas={PANTALLAS}
    ruta="/comidas"
    datos={[COMIDAS_CARGADAS, ALIMENTOS_CARGADOS, SIN_NUMEROS]}
  />
)
export const HabitualesCargando: Story = () => (
  <PantallaEnElShell
    pantallas={PANTALLAS}
    ruta="/comidas"
    datos={[CON_NUMEROS]}
    cargando={[claves.comidas('u1')]}
  />
)
export const HabitualesConError: Story = () => (
  <PantallaEnElShell
    pantallas={PANTALLAS}
    ruta="/comidas"
    datos={[CON_NUMEROS]}
    conError={[claves.comidas('u1')]}
  />
)
export const HabitualesVacia: Story = () => (
  <PantallaEnElShell
    pantallas={PANTALLAS}
    ruta="/comidas"
    datos={[[claves.comidas('u1'), []], ALIMENTOS_CARGADOS, CON_NUMEROS]}
  />
)
export const HabitualesArchivadas: Story = () => (
  <PantallaEnElShell
    pantallas={PANTALLAS}
    ruta="/comidas?ver=archivadas"
    datos={[...TODO, [claves.comidasArchivadas('u1'), [COMIDA_ARCHIVADA]]]}
  />
)
export const ComidaNueva: Story = () => (
  <PantallaEnElShell pantallas={PANTALLAS} ruta="/comidas/nueva" datos={TODO} />
)
export const ComidaParaEditar: Story = () => (
  <PantallaEnElShell pantallas={PANTALLAS} ruta="/comidas/c2" datos={TODO} />
)

const RECETAS_EN_RUTA = '/comidas?pestana=recetas'
const TODO_CON_RECETA: [QueryKey, unknown][] = [
  [claves.comidas('u1'), [...COMIDAS, RECETA]],
  ALIMENTOS_CARGADOS,
]
const HOY = diaDeHoy()
const EN_LA_HELADERA: [QueryKey, unknown] = [
  claves.tandas('u1'),
  [
    tandaDeEjemplo(sumarDias(HOY, -1), { comida_id: RECETA.id, nombre: RECETA.nombre }),
    tandaDeEjemplo(HOY, { id: 't2', nombre: 'Sopa inventada', quedan: 0.5, reservadas: 0 }),
  ],
]
const SIN_SOBRAS: [QueryKey, unknown] = [claves.tandas('u1'), []]

export const Recetas: Story = () => (
  <PantallaEnElShell
    pantallas={PANTALLAS}
    ruta={RECETAS_EN_RUTA}
    datos={[...TODO_CON_RECETA, CON_NUMEROS, EN_LA_HELADERA]}
  />
)
export const RecetasSinSobras: Story = () => (
  <PantallaEnElShell
    pantallas={PANTALLAS}
    ruta={RECETAS_EN_RUTA}
    datos={[...TODO_CON_RECETA, CON_NUMEROS, SIN_SOBRAS]}
  />
)
export const RecetasCargando: Story = () => (
  <PantallaEnElShell
    pantallas={PANTALLAS}
    ruta={RECETAS_EN_RUTA}
    datos={[CON_NUMEROS]}
    cargando={[claves.comidas('u1'), claves.tandas('u1')]}
  />
)
export const RecetasConError: Story = () => (
  <PantallaEnElShell
    pantallas={PANTALLAS}
    ruta={RECETAS_EN_RUTA}
    datos={[CON_NUMEROS]}
    conError={[claves.comidas('u1'), claves.tandas('u1')]}
  />
)
export const RecetasVacia: Story = () => (
  <PantallaEnElShell pantallas={PANTALLAS} ruta={RECETAS_EN_RUTA} datos={[...TODO, SIN_SOBRAS]} />
)
export const UnaReceta: Story = () => (
  <PantallaEnElShell
    pantallas={PANTALLAS}
    ruta="/comidas/r1"
    datos={[...TODO_CON_RECETA, CON_NUMEROS]}
  />
)
export const UnaRecetaSinNumeros: Story = () => (
  <PantallaEnElShell
    pantallas={PANTALLAS}
    ruta="/comidas/r1"
    datos={[...TODO_CON_RECETA, SIN_NUMEROS]}
  />
)
export const RecetaNueva: Story = () => (
  <PantallaEnElShell pantallas={PANTALLAS} ruta="/comidas/nueva?tipo=receta" datos={TODO} />
)
export const RecetaParaEditar: Story = () => (
  <PantallaEnElShell
    pantallas={PANTALLAS}
    ruta="/comidas/r1?editar=1"
    datos={[...TODO_CON_RECETA, CON_NUMEROS]}
  />
)

export const Alimentos: Story = () => (
  <PantallaEnElShell pantallas={PANTALLAS} ruta={ALIMENTOS_EN_RUTA} datos={TODO} />
)
export const AlimentosCargando: Story = () => (
  <PantallaEnElShell
    pantallas={PANTALLAS}
    ruta={ALIMENTOS_EN_RUTA}
    datos={[CON_NUMEROS]}
    cargando={[claves.alimentos('u1')]}
  />
)
export const AlimentosConError: Story = () => (
  <PantallaEnElShell
    pantallas={PANTALLAS}
    ruta={ALIMENTOS_EN_RUTA}
    datos={[CON_NUMEROS]}
    conError={[claves.alimentos('u1')]}
  />
)
export const AlimentosSinResultados: Story = () => (
  <PantallaEnElShell pantallas={PANTALLAS} ruta={`${ALIMENTOS_EN_RUTA}&q=quinoto`} datos={TODO} />
)
export const AlimentosArchivados: Story = () => (
  <PantallaEnElShell
    pantallas={PANTALLAS}
    ruta={`${ALIMENTOS_EN_RUTA}&ver=archivados`}
    datos={[...TODO, [claves.alimentosArchivados('u1'), [ALIMENTO_ARCHIVADO]]]}
  />
)
export const AlimentoDelCatalogo: Story = () => (
  <PantallaEnElShell pantallas={PANTALLAS} ruta="/comidas/alimentos/arroz-cocido" datos={TODO} />
)
export const AlimentoPropio: Story = () => (
  <PantallaEnElShell pantallas={PANTALLAS} ruta="/comidas/alimentos/yogur" datos={TODO} />
)
export const AlimentoSinNumeros: Story = () => (
  <PantallaEnElShell
    pantallas={PANTALLAS}
    ruta="/comidas/alimentos/yogur"
    datos={[ALIMENTOS_CARGADOS, SIN_NUMEROS]}
  />
)
export const AlimentoNuevo: Story = () => (
  <PantallaEnElShell
    pantallas={PANTALLAS}
    ruta="/comidas/alimentos/nuevo?nombre=quinoto"
    datos={TODO}
  />
)
export const AlimentoParaEditar: Story = () => (
  <PantallaEnElShell pantallas={PANTALLAS} ruta="/comidas/alimentos/yogur/editar" datos={TODO} />
)
