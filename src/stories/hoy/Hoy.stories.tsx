import type { Story } from '@ladle/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { Toaster } from '@/components/ui/sonner'
import { claves } from '@/datos/claves'
import { diaDeHoy, sumarDias } from '@/lib/dia'
import Hoy from '@/paginas/Hoy'
import { HojaDeEditar } from '@/paginas/hoy/HojaDeEditar'
import { HojaDeOtraCantidad } from '@/paginas/hoy/HojaDeOtraCantidad'
import { HojaDeRegistrar } from '@/paginas/hoy/HojaDeRegistrar'
import { HojaDeAjustarTanda } from '@/paginas/cocina/HojaDeAjustarTanda'
import { HojaDeCocinar } from '@/paginas/cocina/HojaDeCocinar'
import { HojaDeComerSobra } from '@/paginas/cocina/HojaDeComerSobra'
import { HojaDePlanearSobra } from '@/paginas/cocina/HojaDePlanearSobra'
import { OfrecerHabitual } from '@/paginas/hoy/OfrecerHabitual'
import { PantallaEnElShell } from '../_mocks/pantalla'
import { ConSesion } from '../_mocks/sesion'
import {
  COMIDAS,
  datosDeHoy,
  planDe,
  planeadaDeEjemplo,
  RECETA,
  registroDeEjemplo,
  registrosDe,
  tandaDeEjemplo,
  tandaPlaneada,
} from './_ejemplos'

/** La pantalla de un día y sus hojas. Los datos son inventados y no se guarda nada. */
export default { title: 'Páginas / Hoy' }

const HOY = diaDeHoy()
const AYER = sumarDias(HOY, -1)

type Datos = ReturnType<typeof datosDeHoy>
const PANTALLAS = [{ path: '/', element: <Hoy /> }]
const DATOS = datosDeHoy(HOY, {
  sensaciones: { energia: 4, digestion: 3 },
  dia: { sueno_horas: 7.5, sueno_calidad: 4, notas: 'Una nota inventada.' },
})
const REGISTROS = claves.registrosDelDia('u1', HOY)
const PLAN = claves.planEntre('u1', HOY, HOY)
const CIERRE = claves.dia('u1', HOY)
const sin = (clave: readonly unknown[]): Datos =>
  DATOS.filter(([otra]) => JSON.stringify(otra) !== JSON.stringify(clave))

export const Cargando: Story = () => (
  <PantallaEnElShell pantallas={PANTALLAS} ruta="/" datos={sin(REGISTROS)} cargando={[REGISTROS]} />
)
export const ConError: Story = () => (
  <PantallaEnElShell pantallas={PANTALLAS} ruta="/" datos={sin(REGISTROS)} conError={[REGISTROS]} />
)
export const Vacia: Story = () => (
  <PantallaEnElShell pantallas={PANTALLAS} ruta="/" datos={[...sin(REGISTROS), [REGISTROS, []]]} />
)
export const ConDatos: Story = () => (
  <PantallaEnElShell pantallas={PANTALLAS} ruta="/" datos={DATOS} />
)
export const ConPlan: Story = () => (
  <PantallaEnElShell
    pantallas={PANTALLAS}
    ruta="/"
    datos={datosDeHoy(HOY, { plan: planDe(HOY), registros: registrosDe(HOY).slice(0, 1) })}
  />
)
export const ConPlanYNadaAnotado: Story = () => (
  <PantallaEnElShell
    pantallas={PANTALLAS}
    ruta="/"
    datos={datosDeHoy(HOY, { plan: planDe(HOY).slice(1), registros: [] })}
  />
)
export const PlanCargando: Story = () => (
  <PantallaEnElShell pantallas={PANTALLAS} ruta="/" datos={sin(PLAN)} cargando={[PLAN]} />
)
export const PlanConError: Story = () => (
  <PantallaEnElShell pantallas={PANTALLAS} ruta="/" datos={sin(PLAN)} conError={[PLAN]} />
)
export const CierreCargando: Story = () => (
  <PantallaEnElShell pantallas={PANTALLAS} ruta="/" datos={sin(CIERRE)} cargando={[CIERRE]} />
)
export const CierreConError: Story = () => (
  <PantallaEnElShell pantallas={PANTALLAS} ruta="/" datos={sin(CIERRE)} conError={[CIERRE]} />
)

/** Con el router de datos de la app: las hojas lo necesitan para atajar «atrás». */
function Con({
  datos,
  ruta = '/',
  children,
}: {
  datos: Datos
  ruta?: string
  children: ReactNode
}) {
  const [router] = useState(() =>
    createMemoryRouter([{ path: '*', element: children }], { initialEntries: [ruta] })
  )
  const [cliente] = useState(() => {
    const nuevo = new QueryClient({
      defaultOptions: { queries: { enabled: false, staleTime: Infinity } },
    })
    // Sin desarmar el par acá adentro: `sonarjs/no-hook-setter-in-body` se cae con eso (eslint-plugin-sonarjs 4.2.3).
    for (const par of datos) nuevo.setQueryData(par[0], par[1])
    return nuevo
  })
  return (
    <QueryClientProvider client={cliente}>
      <ConSesion>
        <RouterProvider router={router} />
      </ConSesion>
    </QueryClientProvider>
  )
}

const Pagina = () => (
  <>
    <Hoy />
    <Toaster />
  </>
)

export const NumerosOcultos: Story = () => (
  <Con datos={datosDeHoy(HOY, { ocultar: true })}>
    <Pagina />
  </Con>
)
export const SinObjetivo: Story = () => (
  <Con datos={datosDeHoy(HOY, { objetivos: [], registros: registrosDe(HOY).slice(0, 2) })}>
    <Pagina />
  </Con>
)
export const OtroDia: Story = () => (
  <Con
    ruta={`/?dia=${AYER}`}
    datos={[...datosDeHoy(HOY), ...datosDeHoy(AYER, { dia: { completo: true } })]}
  >
    <Pagina />
  </Con>
)

export const OtroDiaConPlan: Story = () => (
  <Con
    ruta={`/?dia=${AYER}`}
    datos={[
      ...datosDeHoy(HOY),
      ...datosDeHoy(AYER, {
        plan: [
          ...planDe(AYER),
          planeadaDeEjemplo(AYER, 'colacion', {
            nombre: 'Fruta inventada',
            registro: { id: 'r-2', nombre: 'Fruta inventada', comida_id: null, dia: HOY },
          }),
        ],
      }),
    ]}
  >
    <Pagina />
  </Con>
)

const Registrar = ({ dia = HOY }: { dia?: string }) => (
  <HojaDeRegistrar
    dia={dia}
    hoy={HOY}
    origen={null}
    ocultarNumeros={false}
    onRegistrado={() => {}}
  />
)
export const HojaRegistrar: Story = () => (
  <Con datos={datosDeHoy(HOY)}>
    <Registrar />
  </Con>
)
export const HojaOtraCosa: Story = () => (
  <Con datos={datosDeHoy(HOY)}>
    <HojaDeRegistrar
      dia={HOY}
      hoy={HOY}
      origen={null}
      ocultarNumeros={false}
      enLugarDe={planeadaDeEjemplo(HOY, 'cena', { comida: COMIDAS[2] })}
      onRegistrado={() => {}}
    />
  </Con>
)
export const HojaRegistrarSinNada: Story = () => (
  <Con datos={datosDeHoy(HOY, { comidas: [], recientes: [] })}>
    <Registrar dia={AYER} />
  </Con>
)
export const HojaRegistrarCargando: Story = () => (
  <Con datos={datosDeHoy(HOY).filter(([clave]) => !clave.includes('comidas'))}>
    <Registrar />
  </Con>
)
export const HojaEditar: Story = () => (
  <Con datos={datosDeHoy(HOY)}>
    <HojaDeEditar registro={registrosDe(HOY)[1]} origen={null} ocultarNumeros={false} />
  </Con>
)
export const HojaEditarAOjo: Story = () => (
  <Con datos={datosDeHoy(HOY)}>
    <HojaDeEditar registro={registrosDe(HOY)[2]} origen={null} ocultarNumeros={false} />
  </Con>
)

// ── Recetas y sobras ─────────────────────────────────────────────────────────

const SOBRA = tandaDeEjemplo(AYER)
const DE_LA_TANDA = registroDeEjemplo(HOY, 'almuerzo', '13:00', RECETA.nombre, {
  comida_id: RECETA.id,
  tanda_id: SOBRA.id,
  tanda_porciones: 1,
  items: tandaPlaneada(AYER).items.map((i, n) => ({ ...i, id: `i-${n}`, gramos: i.gramos / 4 })),
})
const CON_SOBRA = datosDeHoy(HOY, {
  comidas: [...COMIDAS, RECETA],
  tandas: [SOBRA],
  registros: [DE_LA_TANDA],
  plan: [
    planeadaDeEjemplo(HOY, 'merienda', { comida: RECETA }),
    planeadaDeEjemplo(HOY, 'cena', { comida: RECETA, tanda: tandaPlaneada(AYER), porciones: 2 }),
  ],
})

export const ConRecetasYSobras: Story = () => (
  <Con datos={CON_SOBRA}>
    <Pagina />
  </Con>
)
export const HojaRegistrarConSobras: Story = () => (
  <Con datos={CON_SOBRA}>
    <Registrar />
  </Con>
)
export const HojaOtraCantidad: Story = () => (
  <Con datos={CON_SOBRA}>
    <HojaDeOtraCantidad
      planeada={planeadaDeEjemplo(HOY, 'cena', {
        comida: RECETA,
        tanda: tandaPlaneada(AYER),
        porciones: 2,
      })}
      origen={null}
      onComi={() => {}}
    />
  </Con>
)
export const HojaEditarPorciones: Story = () => (
  <Con datos={CON_SOBRA}>
    <HojaDeEditar registro={DE_LA_TANDA} origen={null} ocultarNumeros={false} />
  </Con>
)
export const HojaCocinar: Story = () => (
  <Con
    datos={[
      ...CON_SOBRA,
      [
        claves.planEntre('u1', HOY, sumarDias(HOY, 13)),
        [
          planeadaDeEjemplo(HOY, 'cena', { comida: RECETA, porciones: 2 }),
          planeadaDeEjemplo(sumarDias(HOY, 2), 'almuerzo', { comida: RECETA }),
        ],
      ],
    ]}
  >
    <HojaDeCocinar receta={RECETA} origen={null} />
  </Con>
)
export const HojaComerSobra: Story = () => (
  <Con datos={CON_SOBRA}>
    <HojaDeComerSobra tanda={SOBRA} origen={null} onRegistrado={() => {}} />
  </Con>
)
export const HojaPlanearSobra: Story = () => (
  <Con datos={CON_SOBRA}>
    <HojaDePlanearSobra tanda={SOBRA} origen={null} />
  </Con>
)
export const HojaAjustarSobra: Story = () => (
  <Con datos={CON_SOBRA}>
    <HojaDeAjustarTanda tanda={SOBRA} origen={null} />
  </Con>
)

export const GuardarComoHabitual: Story = () => (
  <Con datos={datosDeHoy(HOY)}>
    <main className="mx-auto flex max-w-160 p-6">
      <OfrecerHabitual
        oferta={{ nombre: 'Arroz blanco y Huevo duro', momento: 'almuerzo', ingredientes: [] }}
        onGuardada={() => {}}
        onAhoraNo={() => {}}
      />
    </main>
  </Con>
)
