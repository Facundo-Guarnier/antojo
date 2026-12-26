import { useEffect, useEffectEvent, type ReactNode } from 'react'
import { useBlocker } from 'react-router-dom'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { volverElFoco } from '@/paginas/hoy/volverElFoco'

interface Props {
  abierta: boolean
  /** También con «atrás»: cierra la hoja en vez de salir de la pantalla. */
  onCerrar: () => void
  /** Si hay algo sin guardar, para avisar antes de cerrar o recargar la página. */
  hayCambios: () => boolean
  titulo: string
  /** El botón que la abrió: al cerrar vuelve ahí el foco. */
  origen: HTMLElement | null
  children: ReactNode
}

/** Hoja inferior, a todo el ancho en el teléfono y centrada en pantallas más grandes. */
export function Hoja({ abierta, onCerrar, hayCambios, titulo, origen, children }: Props) {
  const bloqueo = useBlocker(abierta)
  const cerrarEnVezDeSalir = useEffectEvent(onCerrar)
  useEffect(() => {
    if (bloqueo.state !== 'blocked') return
    bloqueo.reset()
    cerrarEnVezDeSalir()
  }, [bloqueo])

  const preguntarSiHaceFalta = useEffectEvent((evento: BeforeUnloadEvent) => {
    if (hayCambios()) evento.preventDefault()
  })
  useEffect(() => {
    if (!abierta) return
    const avisar = (evento: BeforeUnloadEvent) => preguntarSiHaceFalta(evento)
    window.addEventListener('beforeunload', avisar)
    return () => window.removeEventListener('beforeunload', avisar)
  }, [abierta])

  return (
    <Sheet
      open={abierta}
      onOpenChange={(abrir) => {
        if (!abrir) onCerrar()
      }}
    >
      <SheetContent
        side="bottom"
        aria-describedby={undefined}
        // El alto mínimo evita que salte al pasar de una pestaña a otra.
        className="mx-auto flex min-h-[min(36rem,80%)] max-w-160 flex-col pb-[max(1.5rem,env(safe-area-inset-bottom))]"
        onCloseAutoFocus={(evento) => {
          evento.preventDefault()
          volverElFoco(origen)
        }}
      >
        <SheetHeader>
          <SheetTitle>{titulo}</SheetTitle>
        </SheetHeader>
        {children}
      </SheetContent>
    </Sheet>
  )
}
