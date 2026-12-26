import { QueryClientProvider, type QueryKey } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, Link, RouterProvider, type RouteObject } from 'react-router-dom'
import { Toaster } from '@/components/ui/sonner'
import { claves } from '@/datos/claves'
import { crearClienteDeConsultas } from '@/lib/consultas'
import { ProveedorTema } from '@/lib/proveedor-tema'
import { ConSesion } from '@/stories/_mocks/sesion'

// jsdom no lo trae y Radix lo usa para medir interruptores, radios y menús.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

export const CON_NUMEROS: [QueryKey, unknown] = [
  claves.preferencias('u1'),
  { ocultar_numeros: false, consentimiento_version: 1, consentimiento_en: '2026-03-10T12:00:00Z' },
]

/** La pantalla con el router de la app, la caché cargada y un enlace para salir de ella. */
export function montar(pantallas: RouteObject[], ruta: string, datos: [QueryKey, unknown][]) {
  const consultas = crearClienteDeConsultas()
  for (const [clave, valor] of datos) consultas.setQueryData(clave, valor)
  const router = createMemoryRouter(
    [
      ...pantallas.map((p) => ({
        ...p,
        element: (
          <>
            {p.element}
            <Link to="/otra">Salir</Link>
          </>
        ),
      })),
      { path: '/otra', element: <p>otra pantalla</p> },
    ],
    { initialEntries: [ruta] }
  )
  render(
    <ProveedorTema persistir={false}>
      <QueryClientProvider client={consultas}>
        <ConSesion>
          <RouterProvider router={router} />
          <Toaster />
        </ConSesion>
      </QueryClientProvider>
    </ProveedorTema>
  )
  return { usuario: userEvent.setup(), router, consultas }
}
