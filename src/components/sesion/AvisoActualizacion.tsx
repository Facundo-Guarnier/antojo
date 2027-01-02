import { useEffect, useState } from 'react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { estaEscribiendo } from '@/hooks/estaEscribiendo'
import { useActualizacionPWA } from '@/hooks/useActualizacionPWA'

const CADA_CUANTO_MIRA = 3_000

/**
 * Hay una versión nueva publicada. Recarga la página, así que espera a que no se esté escribiendo nada. Mientras tanto la app
 * abierta sigue andando: sus archivos quedan guardados en el dispositivo.
 */
export default function AvisoActualizacion() {
  const { hayActualizacion, aplicar } = useActualizacionPWA()
  const [sePuede, setSePuede] = useState(false)
  const esperando = hayActualizacion && !sePuede

  useEffect(() => {
    if (!esperando) return
    const mirar = () => {
      if (!estaEscribiendo()) setSePuede(true)
    }
    const primera = setTimeout(mirar)
    const reloj = setInterval(mirar, CADA_CUANTO_MIRA)
    return () => {
      clearTimeout(primera)
      clearInterval(reloj)
    }
  }, [esperando])

  return (
    <AlertDialog open={hayActualizacion && sePuede}>
      <AlertDialogContent onEscapeKeyDown={(e) => e.preventDefault()}>
        <AlertDialogHeader>
          <AlertDialogTitle>Hay una versión nueva</AlertDialogTitle>
          <AlertDialogDescription>
            Actualizá para seguir. Lo que cargaste ya está guardado.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogAction onClick={aplicar}>Actualizar</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
