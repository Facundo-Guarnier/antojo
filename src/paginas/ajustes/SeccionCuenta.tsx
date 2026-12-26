import { CircleUserRound, ExternalLink, LogOut } from 'lucide-react'
import { CardSeccion } from '@/components/card-seccion'
import { useSalir } from '@/components/sesion/useSalir'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/circular-progress'
import { urlMiCuenta } from '@/lib/auth'
import { useSesion } from '@/lib/sesion'

export function SeccionCuenta() {
  const { usuario } = useSesion()
  const { salir, saliendo, error } = useSalir()
  return (
    <CardSeccion
      titulo="Cuenta"
      icono={<CircleUserRound aria-hidden="true" />}
      descripcion="Entrás con Guarnold ID. La contraseña, la verificación en dos pasos y los dispositivos se manejan ahí."
      mensaje={
        error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : undefined
      }
      acciones={
        <>
          <Button variant="text" onClick={salir} disabled={saliendo}>
            {saliendo ? <Spinner /> : <LogOut aria-hidden="true" />}
            {saliendo ? 'Saliendo…' : 'Cerrar sesión'}
          </Button>
          {urlMiCuenta ? (
            <Button asChild variant="tonal">
              <a href={urlMiCuenta} target="_blank" rel="noopener noreferrer">
                <ExternalLink aria-hidden="true" />
                Mi cuenta
              </a>
            </Button>
          ) : null}
        </>
      }
    >
      {usuario?.email ? (
        <p className="text-m3-body-lg [overflow-wrap:anywhere]">{usuario.email}</p>
      ) : null}
    </CardSeccion>
  )
}
