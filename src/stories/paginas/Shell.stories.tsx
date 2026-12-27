import type { Story } from '@ladle/react'
import type { ReactNode } from 'react'
import type { RouteObject } from 'react-router-dom'
import Ajustes from '@/paginas/Ajustes'
import Comidas from '@/paginas/Comidas'
import Hoy from '@/paginas/Hoy'
import NoExiste from '@/paginas/NoExiste'
import { PantallaEnElShell } from '../_mocks/pantalla'

/** El marco de la app con cada destino. La navegación funciona entre los tres. */
export default { title: 'Páginas / Shell' }

function PantallaRota(): ReactNode {
  throw new Error('Error de ejemplo')
}

const PANTALLAS: RouteObject[] = [
  { path: '/', element: <Hoy /> },
  { path: '/comidas', element: <Comidas /> },
  { path: '/ajustes', element: <Ajustes /> },
  { path: '/rota', element: <PantallaRota /> },
  {
    path: '/sin-descargar',
    loader: () => Promise.reject(new TypeError('Failed to fetch')),
    element: null,
  },
  { path: '*', element: <NoExiste /> },
]

/** Sin datos en la caché, los tres destinos se ven cargando: sus stories con datos están aparte. */
const EnElShell = ({ ruta }: { ruta: string }) => (
  <PantallaEnElShell pantallas={PANTALLAS} ruta={ruta} />
)

export const EnHoy: Story = () => <EnElShell ruta="/" />
export const EnComidas: Story = () => <EnElShell ruta="/comidas" />
export const EnAjustes: Story = () => <EnElShell ruta="/ajustes" />
export const PaginaInexistente: Story = () => <EnElShell ruta="/no-existe" />
export const PantallaQueSeRompe: Story = () => <EnElShell ruta="/rota" />
export const PantallaSinDescargar: Story = () => <EnElShell ruta="/sin-descargar" />
