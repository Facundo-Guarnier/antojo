import { useEffect } from 'react'
import { useLocation, useRouteError } from 'react-router-dom'
import { EstadoError } from '@/components/estado-error'
import { Button } from '@/components/ui/button'
import { reportarError } from '@/errores'

/** Una pantalla no se pudo descargar: pasa con la app abierta mientras se publica una versión nueva. */
export function ErrorDePantalla() {
  const error = useRouteError()
  const { pathname } = useLocation()
  useEffect(() => reportarError(error, { donde: `ruta ${pathname}` }), [error, pathname])

  return (
    <div className="flex flex-col items-center pb-10">
      <EstadoError
        mensaje="Esta pantalla no se pudo cargar"
        detalle="Lo que ya guardaste no se pierde. Recargá la página para volver a intentarlo."
        className="pb-6"
      />
      <Button variant="tonal" onClick={() => window.location.reload()}>
        Recargar
      </Button>
    </div>
  )
}
