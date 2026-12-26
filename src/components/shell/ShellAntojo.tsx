import { CircleUserRound, LogOut, MonitorOff } from 'lucide-react'
import { Link, Outlet, ScrollRestoration, useLocation } from 'react-router-dom'
import { AppShell, type AccionCuentaShell } from '@/components/app-shell'
import { useConfirmar } from '@/components/dialogo-confirmar'
import { destinosPara } from '@/components/shell/destinos'
import { useContenidoEstable } from '@/components/shell/useContenidoEstable'
import { toast, Toaster } from '@/components/ui/sonner'
import { urlMiCuenta } from '@/lib/auth'
import { MARCA, VERSION } from '@/lib/marca'
import { useSesion } from '@/lib/sesion'

/** El marco de todas las pantallas con sesión: navegación, cuenta y el contenido de la ruta. */
export function ShellAntojo() {
  const { usuario, cerrar } = useSesion()
  const { pathname } = useLocation()
  const [dialogo, confirmar] = useConfirmar()
  const [hueco, contenido] = useContenidoEstable(<Outlet />)

  const cerrarSesion = () =>
    cerrar().catch(() =>
      toast.error(
        'No se pudo cerrar la sesión: sigue abierta. Revisá tu conexión y probá de nuevo.'
      )
    )

  const cerrarTodas = async () => {
    const seguir = await confirmar({
      titulo: '¿Cerrar la sesión en todos los dispositivos?',
      descripcion:
        'También se cierra en todas las apps de tu cuenta, y vas a tener que entrar de nuevo.',
      accion: 'Cerrar en todos',
      destructivo: true,
    })
    if (!seguir) return
    await cerrar({ todas: true }).catch(() =>
      toast.error(
        'No se pudieron cerrar las sesiones: siguen abiertas. Revisá tu conexión y probá de nuevo.'
      )
    )
  }

  const accionesCuenta: AccionCuentaShell[] = [
    ...(urlMiCuenta
      ? [
          {
            id: 'mi-cuenta',
            etiqueta: 'Mi cuenta',
            icono: <CircleUserRound aria-hidden="true" />,
            enlace: <Link to={urlMiCuenta} target="_blank" rel="noopener noreferrer" />,
          },
        ]
      : []),
    {
      id: 'cerrar-todas',
      etiqueta: 'Cerrar todas las sesiones',
      icono: <MonitorOff aria-hidden="true" />,
      onSelect: () => void cerrarTodas(),
    },
    {
      id: 'cerrar-sesion',
      etiqueta: 'Cerrar sesión',
      icono: <LogOut aria-hidden="true" />,
      onSelect: () => void cerrarSesion(),
    },
  ]

  return (
    <>
      <AppShell
        marca={MARCA}
        destinos={destinosPara(pathname)}
        cuenta={{ email: usuario?.email ?? 'Tu cuenta', version: `v${VERSION}` }}
        accionesCuenta={accionesCuenta}
        claveColapso="antojo:shell:colapsado"
      >
        {hueco}
      </AppShell>
      {contenido}
      <ScrollRestoration />
      {dialogo}
      <Toaster />
    </>
  )
}
