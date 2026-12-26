import type { Story } from '@ladle/react'
import { useState, type ReactNode } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { conLimites } from '@/components/shell/limites'
import { ShellAntojo } from '@/components/shell/ShellAntojo'
import Ajustes from '@/paginas/Ajustes'
import Comidas from '@/paginas/Comidas'
import Hoy from '@/paginas/Hoy'
import NoExiste from '@/paginas/NoExiste'
import { ConSesion } from '../_mocks/sesion'

/** El marco de la app con cada destino. La navegación funciona entre los tres. */
export default { title: 'Páginas / Shell' }

function PantallaRota(): ReactNode {
  throw new Error('Error de ejemplo')
}

function EnElShell({ ruta }: { ruta: string }) {
  const [router] = useState(() =>
    createMemoryRouter(
      [
        {
          element: <ShellAntojo />,
          children: conLimites([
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
          ]),
        },
      ],
      { initialEntries: [ruta] }
    )
  )
  return (
    <ConSesion>
      <RouterProvider router={router} />
    </ConSesion>
  )
}

export const EnHoy: Story = () => <EnElShell ruta="/" />
export const EnComidas: Story = () => <EnElShell ruta="/comidas" />
export const EnAjustes: Story = () => <EnElShell ruta="/ajustes" />
export const PaginaInexistente: Story = () => <EnElShell ruta="/no-existe" />
export const PantallaQueSeRompe: Story = () => <EnElShell ruta="/rota" />
export const PantallaSinDescargar: Story = () => <EnElShell ruta="/sin-descargar" />
