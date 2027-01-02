import { ShieldCheck } from 'lucide-react'
import { CardSeccion } from '@/components/card-seccion'
import { useConfirmar } from '@/components/dialogo-confirmar'
import { PuntosDePrivacidad } from '@/components/sesion/PantallaConsentimientoPuntos'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/circular-progress'
import { useRetirarConsentimiento } from '@/datos/consentimiento'
import { usePreferencias } from '@/datos/preferencias'
import { formatearFecha, parsearInstante } from '@/lib/fechas'

export function SeccionPrivacidad() {
  const { data } = usePreferencias()
  const retirar = useRetirarConsentimiento()
  const [dialogo, confirmar] = useConfirmar()
  const dado = data?.consentimiento_en ? parsearInstante(data.consentimiento_en) : null

  async function pedirRetirar() {
    const seguir = await confirmar({
      titulo: '¿Retirar tu consentimiento?',
      descripcion:
        'Antojo deja de guardar datos nuevos y se cierra hasta que lo des otra vez. Lo que ya cargaste no se borra: vas a poder exportarlo o borrarlo desde la pantalla que aparece, sin darlo de nuevo.',
      accion: 'Retirar',
      destructivo: true,
    })
    if (seguir) retirar.mutate()
  }

  return (
    <CardSeccion
      titulo="Privacidad"
      icono={<ShieldCheck aria-hidden="true" />}
      descripcion={
        dado ? `Diste tu consentimiento el ${formatearFecha(dado)}.` : 'Qué pasa con lo que cargás.'
      }
      mensaje={
        retirar.isError ? (
          <Alert variant="destructive">
            <AlertDescription>
              No pudimos confirmar que se haya retirado. Revisá tu conexión y probá de nuevo.
            </AlertDescription>
          </Alert>
        ) : undefined
      }
      acciones={
        <Button
          variant="text"
          className="text-error"
          disabled={retirar.isPending}
          onClick={() => void pedirRetirar()}
        >
          {retirar.isPending ? <Spinner /> : null}
          Retirar mi consentimiento
        </Button>
      }
    >
      <PuntosDePrivacidad />
      <p className="mt-3 text-m3-body-md text-on-surface-variant">
        Tu lista de compras se guarda también en este dispositivo, para usarla sin señal. Se borra
        al cerrar la sesión.
      </p>
      {dialogo}
    </CardSeccion>
  )
}
