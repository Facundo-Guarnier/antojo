import { QueryClientProvider } from '@tanstack/react-query'
import { lazy, Suspense, type ComponentType } from 'react'
import { createBrowserRouter, Outlet, RouterProvider, type RouteObject } from 'react-router-dom'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { MarcaDeTextoEscrito } from '@/components/sesion/MarcaDeTextoEscrito'
import { PantallaCargando, PantallaSinConfigurar } from '@/components/sesion/PantallasDeEspera'
import { ProveedorSesion } from '@/components/sesion/ProveedorSesion'
import { Puertas } from '@/components/sesion/Puertas'
import { ErrorDePantalla } from '@/components/shell/ErrorDePantalla'
import { conLimites } from '@/components/shell/limites'
import { TooltipProvider } from '@/components/ui/tooltip'
import { consentimientoEnLaBase } from '@/datos/consentimiento'
import { VARIABLES_FALTANTES } from '@/lib/configuracion'
import { clienteDeConsultas } from '@/lib/consultas'
import { ProveedorDeTextoEscrito } from '@/paginas/hoy/escribir/ProveedorDeTextoEscrito'

/** En diferido: no hace falta para abrir. Si no se pudo bajar, la app sigue sin el aviso. */
const AvisoActualizacion = lazy<ComponentType>(() =>
  import('@/components/sesion/AvisoActualizacion').catch(() => ({ default: () => null }))
)

/** Una pantalla que se descarga recién al entrar. */
const alEntrar = (cargar: () => Promise<{ default: ComponentType }>) => async () => ({
  Component: (await cargar()).default,
})

const RUTAS: RouteObject[] = [
  {
    hydrateFallbackElement: <PantallaCargando />,
    // Si no se pudo bajar una pantalla sin shell, el error se ve solo.
    errorElement: <ErrorDePantalla />,
    children: [
      { path: '/entrar', lazy: alEntrar(() => import('@/paginas/Entrar')) },
      {
        element: (
          <Puertas consentimiento={consentimientoEnLaBase}>
            <ProveedorDeTextoEscrito>
              <Outlet />
              <MarcaDeTextoEscrito />
            </ProveedorDeTextoEscrito>
          </Puertas>
        ),
        children: [
          {
            // En diferido: quien todavía no entró no lo baja. Se pide a la vez que la pantalla, no después.
            lazy: async () => ({
              Component: (await import('@/components/shell/ShellAntojo')).ShellAntojo,
            }),
            children: conLimites([
              { path: '/', lazy: alEntrar(() => import('@/paginas/Hoy')) },
              { path: '/semana', lazy: alEntrar(() => import('@/paginas/Semana')) },
              {
                path: '/eventos/nuevo',
                lazy: alEntrar(() => import('@/paginas/eventos/PaginaEditarEvento')),
              },
              {
                path: '/eventos/:id',
                lazy: alEntrar(() => import('@/paginas/eventos/PaginaDeEvento')),
              },
              {
                path: '/eventos/:id/editar',
                lazy: alEntrar(() => import('@/paginas/eventos/PaginaEditarEvento')),
              },
              { path: '/comidas', lazy: alEntrar(() => import('@/paginas/Comidas')) },
              {
                path: '/comidas/nueva',
                lazy: alEntrar(() => import('@/paginas/comidas/habituales/PaginaDeComida')),
              },
              {
                path: '/comidas/:id',
                lazy: alEntrar(() => import('@/paginas/comidas/habituales/PaginaDeComida')),
              },
              {
                path: '/comidas/alimentos/nuevo',
                lazy: alEntrar(() => import('@/paginas/comidas/alimentos/PaginaEditarAlimento')),
              },
              {
                path: '/comidas/alimentos/:id',
                lazy: alEntrar(() => import('@/paginas/comidas/alimentos/PaginaDeAlimento')),
              },
              {
                path: '/comidas/alimentos/:id/editar',
                lazy: alEntrar(() => import('@/paginas/comidas/alimentos/PaginaEditarAlimento')),
              },
              { path: '/compras', lazy: alEntrar(() => import('@/paginas/Compras')) },
              { path: '/ajustes', lazy: alEntrar(() => import('@/paginas/Ajustes')) },
              {
                path: '/ajustes/objetivos',
                lazy: alEntrar(() => import('@/paginas/ajustes/PaginaDeObjetivos')),
              },
              {
                path: '/ajustes/ia',
                lazy: alEntrar(() => import('@/paginas/ajustes/ia/PaginaDeIA')),
              },
              { path: '*', lazy: alEntrar(() => import('@/paginas/NoExiste')) },
            ]),
          },
        ],
      },
    ],
  },
]

const router = createBrowserRouter(RUTAS)

export default function App() {
  return (
    <ErrorBoundary nombre="raiz">
      {VARIABLES_FALTANTES.length > 0 ? (
        <PantallaSinConfigurar faltantes={VARIABLES_FALTANTES} />
      ) : (
        <QueryClientProvider client={clienteDeConsultas}>
          <TooltipProvider>
            <ProveedorSesion>
              <RouterProvider router={router} />
            </ProveedorSesion>
            <Suspense fallback={null}>
              <AvisoActualizacion />
            </Suspense>
          </TooltipProvider>
        </QueryClientProvider>
      )}
    </ErrorBoundary>
  )
}
