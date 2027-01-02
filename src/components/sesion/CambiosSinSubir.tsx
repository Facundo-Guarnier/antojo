import { useEffect, useEffectEvent, useState } from 'react'
import { DialogoConfirmar } from '@/components/dialogo-confirmar'
import { subirLoPendiente } from '@/datos/lista'
import { cambiosSinSubir } from '@/lib/almacen-local'

export interface PropsDeCambiosSinSubir {
  cuenta: string
  /** `true` para cerrar la sesión igual. */
  onDecidir: (seguir: boolean) => void
}

const ESPERA = 5_000

/** Cerrar la sesión borra la lista del dispositivo. Intenta subir lo que falta y, si no puede, avisa antes. */
export function CambiosSinSubir({ cuenta, onDecidir }: PropsDeCambiosSinSubir) {
  const [quedan, setQuedan] = useState(0)
  const mirar = useEffectEvent(() => {
    const faltan = cambiosSinSubir(cuenta)
    if (faltan === 0) onDecidir(true)
    else setQuedan(faltan)
  })
  useEffect(() => {
    let vivo = true
    const esperar = new Promise((seguir) => setTimeout(seguir, ESPERA))
    void Promise.race([subirLoPendiente(cuenta), esperar]).then(() => {
      if (vivo) mirar()
    })
    return () => {
      vivo = false
    }
  }, [cuenta])

  return (
    <DialogoConfirmar
      open={quedan > 0}
      onOpenChange={(abrir) => {
        if (!abrir) onDecidir(false)
      }}
      onConfirmar={() => onDecidir(true)}
      titulo={
        quedan === 1
          ? 'Hay un cambio de tu lista sin subir'
          : `Hay ${quedan} cambios de tu lista sin subir`
      }
      descripcion="Lo que anotaste sin conexión todavía está solo en este dispositivo. Si cerrás la sesión ahora, se pierde."
      accion="Cerrar igual"
      cancelar="Seguir acá"
      destructivo
    />
  )
}
