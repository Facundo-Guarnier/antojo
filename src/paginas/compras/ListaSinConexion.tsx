import { Wifi } from 'lucide-react'
import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { PageShell } from '@/components/page-shell'
import ListaAlDia from '@/components/sesion/ListaAlDia'
import { Button } from '@/components/ui/button'
import { Toaster } from '@/components/ui/sonner'
import { useLista } from '@/datos/lista'
import { MARCA } from '@/lib/marca'
import { ListaDeCompras } from '@/paginas/compras/ListaDeCompras'
import { escribirRango } from '@/paginas/compras/rangos'

interface Props {
  cuenta: string
  /** La tocaron: ya no se cambia sola por la app. */
  onUsar: () => void
  /** Volvió la conexión y se puede entrar. */
  onSeguir?: () => void
}

/** Lo que se ve al abrir la app sin señal, en cualquier dirección: la última lista de compras, sin el resto. */
export default function ListaSinConexion({ cuenta, onUsar, onSeguir }: Props) {
  const { vista, acciones } = useLista(cuenta)
  const navegar = useNavigate()
  useEffect(() => {
    document.title = `Compras · ${MARCA.nombre}`
    return () => {
      document.title = MARCA.nombre
    }
  }, [])

  return (
    <main
      className="min-h-dvh bg-surface pb-[env(safe-area-inset-bottom)]"
      onPointerDownCapture={onUsar}
      onKeyDownCapture={onUsar}
    >
      <PageShell
        title="Compras"
        ancho="lectura"
        subtitle={vista.lista ? `Para el ${escribirRango(vista.lista)}` : undefined}
      >
        <div role="status">
          {onSeguir ? (
            <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 rounded-lg bg-secondary-container px-4 py-2 text-on-secondary-container">
              <p className="flex items-center gap-2 text-m3-body-md">
                <Wifi aria-hidden="true" className="size-5 shrink-0" />
                Volvió la conexión.
              </p>
              <Button
                size="lg"
                className="ml-auto"
                onClick={() => {
                  void navegar('/compras', { replace: true })
                  onSeguir()
                }}
              >
                Abrir Antojo
              </Button>
            </div>
          ) : null}
        </div>
        <ListaDeCompras vista={vista} acciones={acciones} siNoHayNada={null} />
        <p className="mt-6 px-1 text-m3-body-sm text-on-surface-variant">
          Es la última lista que se guardó en este dispositivo. Para actualizarla con el plan o ver
          el resto de Antojo hace falta conexión.
        </p>
      </PageShell>
      <ListaAlDia cuenta={cuenta} />
      <Toaster />
    </main>
  )
}
