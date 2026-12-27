import type { Story } from '@ladle/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { BuscadorDeAlimentos } from '@/components/alimentos/BuscadorDeAlimentos'
import { ListaDeAlimentos } from '@/components/alimentos/ListaDeAlimentos'
import { renglonNuevo, type Renglon } from '@/components/alimentos/renglones'
import { useListaDeAlimentos } from '@/components/alimentos/useListaDeAlimentos'
import type { Alimento } from '@/datos/alimentos'
import { claves } from '@/datos/claves'
import { cuatroEstadosDeConsulta } from '../_mocks/cuatroEstadosDeConsulta'
import { ConSesion } from '../_mocks/sesion'
import { alimentoDeEjemplo, ARROZ_COCIDO, CARNE, CATALOGO, GUISO, HUEVO } from './_ejemplos'

/** Lo que usan Hoy y Comidas para armar una lista de alimentos con cantidades. */
export default { title: 'Alimentos / Lista' }

const Marco = ({ children }: { children: ReactNode }) => (
  <ConSesion>
    <main className="mx-auto max-w-[840px] p-4">{children}</main>
  </ConSesion>
)

function ConCatalogo({ alimentos, children }: { alimentos: Alimento[]; children: ReactNode }) {
  const [cliente] = useState(() => {
    const nuevo = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } })
    nuevo.setQueryData(claves.alimentos('u1'), alimentos)
    return nuevo
  })
  return (
    <QueryClientProvider client={cliente}>
      <Marco>{children}</Marco>
    </QueryClientProvider>
  )
}

function Lista({ iniciales, ocultar = false }: { iniciales?: Renglon[]; ocultar?: boolean }) {
  const lista = useListaDeAlimentos(iniciales)
  return <ListaDeAlimentos lista={lista} ocultarNumeros={ocultar} onCrearAlimento={() => {}} />
}

const ARMADA: Renglon[] = [
  { ...renglonNuevo(ARROZ_COCIDO, 'r1'), texto: '1,5' },
  renglonNuevo(CARNE, 'r2'),
  { ...renglonNuevo(HUEVO, 'r3'), texto: '' },
  { ...renglonNuevo(ARROZ_COCIDO, 'r4'), medida: 'arroz-cocido-1' },
  renglonNuevo(GUISO, 'r5'),
]

export const ParaProbar: Story = () => (
  <ConCatalogo alimentos={CATALOGO}>
    <Lista />
  </ConCatalogo>
)
export const Armada: Story = () => (
  <ConCatalogo alimentos={CATALOGO}>
    <Lista iniciales={ARMADA} />
  </ConCatalogo>
)
export const NumerosOcultos: Story = () => (
  <ConCatalogo alimentos={CATALOGO}>
    <Lista iniciales={ARMADA.slice(0, 2)} ocultar />
  </ConCatalogo>
)

function Buscando({ inicial }: { inicial: string }) {
  const [texto, setTexto] = useState(inicial)
  return (
    <BuscadorDeAlimentos texto={texto} onTexto={setTexto} onElegir={() => {}} onCrear={() => {}} />
  )
}

export const SinResultados: Story = () => (
  <ConCatalogo alimentos={CATALOGO}>
    <Buscando inicial="quinoto" />
  </ConCatalogo>
)
export const MuchosResultados: Story = () => (
  <ConCatalogo
    alimentos={Array.from({ length: 45 }, (_, i) =>
      alimentoDeEjemplo(`pan-${i}`, `Pan inventado ${i + 1}`, {})
    )}
  >
    <Buscando inicial="pan" />
  </ConCatalogo>
)

const estados = cuatroEstadosDeConsulta(
  () => (
    <Marco>
      <Buscando inicial="arroz" />
    </Marco>
  ),
  {
    principal: claves.alimentos('u1'),
    vacio: [],
    datos: [[claves.alimentos('u1'), CATALOGO]],
  }
)
export const Cargando = estados.Cargando
export const ConError = estados.ConError
export const ConResultados = estados.ConDatos
export const CatalogoVacio: Story = () => (
  <ConCatalogo alimentos={[]}>
    <Buscando inicial="" />
  </ConCatalogo>
)
