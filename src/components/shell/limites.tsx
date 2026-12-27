import { Outlet, useLocation, type RouteObject } from 'react-router-dom'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { ErrorDePantalla } from '@/components/shell/ErrorDePantalla'

function LimiteDePantalla() {
  const { pathname } = useLocation()
  // Con `key`, un error en una pantalla no sigue a la vista al ir a otra.
  return (
    <ErrorBoundary key={pathname} nombre={`ruta ${pathname}`}>
      <Outlet />
    </ErrorBoundary>
  )
}

/**
 * Las pantallas del shell, con sus dos redes: `ErrorDePantalla` si no se pudo descargar y, más adentro, `ErrorBoundary`
 * si se rompe al dibujarse. En ese orden: al revés, React Router atraparía las dos y no se podría reintentar.
 */
export function conLimites(pantallas: RouteObject[]): RouteObject[] {
  return [{ element: <LimiteDePantalla />, errorElement: <ErrorDePantalla />, children: pantallas }]
}
