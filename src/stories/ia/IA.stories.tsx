import type { Story } from '@ladle/react'
import type { QueryKey } from '@tanstack/react-query'
import type { RouteObject } from 'react-router-dom'
import { claves } from '@/datos/claves'
import type { ItemInterpretado } from '@/datos/ia'
import { DialogoDeClave } from '@/paginas/ajustes/ia/DialogoDeClave'
import { DialogoDeModelo } from '@/paginas/ajustes/ia/DialogoDeModelo'
import PaginaDeIA from '@/paginas/ajustes/ia/PaginaDeIA'
import { CargaPorTexto } from '@/paginas/hoy/escribir/CargaPorTexto'
import { leerEntendidos } from '@/paginas/hoy/escribir/entendidos'
import { useCargaEscrita, type CargaEscrita } from '@/paginas/hoy/escribir/useCargaEscrita'
import { PROVEEDORES_IA } from '@/datos/ia'
import { CATALOGO } from '../alimentos/_ejemplos'
import { PantallaEnElShell } from '../_mocks/pantalla'
import { CLAVES_IA, datosDeIA, MODELOS_IA } from './_ejemplos'

/** Claves, modelos y carga por texto. Todo inventado, y no sale ningún pedido. */
export default { title: 'Páginas / IA' }

const ALIMENTOS: [QueryKey, unknown] = [claves.alimentos('u1'), CATALOGO]
const CONSULTAS = [claves.clavesIA('u1'), claves.modelosIA('u1')]

const ITEMS: ItemInterpretado[] = [
  {
    texto: 'dos huevos duros',
    alimento_id: 'huevo',
    porcion_id: 'huevo-0',
    cantidad: 2,
    gramos: null,
  },
  { texto: 'arroz', alimento_id: 'arroz-cocido', porcion_id: null, cantidad: 1, gramos: null },
  {
    texto: 'un pedazo de la torta inventada de la abuela',
    alimento_id: null,
    porcion_id: null,
    cantidad: 1,
    gramos: null,
  },
]

function Escribir({ cambios = {} }: { cambios?: Partial<CargaEscrita> }) {
  const carga = useCargaEscrita()
  return (
    <main className="mx-auto max-w-160 p-4">
      <CargaPorTexto
        carga={{ ...carga, ...cambios }}
        ocultarNumeros={false}
        onIrAAjustes={() => {}}
        onRegistrar={() => {}}
      >
        {null}
      </CargaPorTexto>
    </main>
  )
}

let vez = 0
const ENTENDIDOS = leerEntendidos(ITEMS, CATALOGO, () => `e-${vez++}`)

const PANTALLAS: RouteObject[] = [
  { path: '/ajustes/ia', element: <PaginaDeIA /> },
  { path: '/escribir', element: <Escribir /> },
  {
    path: '/interpretando',
    element: <Escribir cambios={{ texto: 'Dos huevos duros', interpretando: true }} />,
  },
  {
    path: '/entendido',
    element: (
      <Escribir
        cambios={{ revisando: true, entendidos: ENTENDIDOS, pendientes: ENTENDIDOS.slice(2) }}
      />
    ),
  },
  {
    path: '/clave',
    element: (
      <DialogoDeClave
        proveedor={PROVEEDORES_IA[2]}
        reemplaza={false}
        origen={document.body}
        onCerrado={() => {}}
      />
    ),
  },
  {
    path: '/modelo',
    element: (
      <DialogoDeModelo
        claves={CLAVES_IA}
        modelos={MODELOS_IA}
        onAgregado={() => {}}
        onCerrado={() => {}}
        onFoco={() => {}}
      />
    ),
  },
]

export const ConDatos: Story = () => (
  <PantallaEnElShell pantallas={PANTALLAS} ruta="/ajustes/ia" datos={datosDeIA()} />
)
export const SinConfigurar: Story = () => (
  <PantallaEnElShell pantallas={PANTALLAS} ruta="/ajustes/ia" datos={datosDeIA([], [])} />
)
export const Cargando: Story = () => (
  <PantallaEnElShell pantallas={PANTALLAS} ruta="/ajustes/ia" cargando={CONSULTAS} />
)
export const ConError: Story = () => (
  <PantallaEnElShell pantallas={PANTALLAS} ruta="/ajustes/ia" conError={CONSULTAS} />
)
export const CargarClave: Story = () => (
  <PantallaEnElShell pantallas={PANTALLAS} ruta="/clave" datos={datosDeIA()} />
)
export const AgregarModelo: Story = () => (
  <PantallaEnElShell pantallas={PANTALLAS} ruta="/modelo" datos={datosDeIA()} />
)
export const EscribirVacio: Story = () => (
  <PantallaEnElShell pantallas={PANTALLAS} ruta="/escribir" datos={[...datosDeIA(), ALIMENTOS]} />
)
export const EscribirSinConfigurar: Story = () => (
  <PantallaEnElShell
    pantallas={PANTALLAS}
    ruta="/escribir"
    datos={[...datosDeIA([], []), ALIMENTOS]}
  />
)
export const EscribirConError: Story = () => (
  <PantallaEnElShell
    pantallas={PANTALLAS}
    ruta="/escribir"
    datos={[ALIMENTOS]}
    conError={CONSULTAS}
  />
)
export const EscribirInterpretando: Story = () => (
  <PantallaEnElShell
    pantallas={PANTALLAS}
    ruta="/interpretando"
    datos={[...datosDeIA(), ALIMENTOS]}
  />
)
export const LoQueSeEntendio: Story = () => (
  <PantallaEnElShell pantallas={PANTALLAS} ruta="/entendido" datos={[...datosDeIA(), ALIMENTOS]} />
)
