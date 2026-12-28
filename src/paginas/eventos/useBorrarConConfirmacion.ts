import { useConfirmar } from '@/components/dialogo-confirmar'
import { toast } from '@/components/ui/sonner'
import { ErrorDeDatos } from '@/datos/cliente'
import { useBorrarEvento } from '@/datos/eventos'
import { avisarFallo } from '@/paginas/comidas/formulario/fallos'

/** `borrar` pregunta y borra. Los avisos no nombran el evento: pueden verse de pasada. */
export function useBorrarConConfirmacion(alBorrar: () => void) {
  const [dialogo, confirmar] = useConfirmar()
  const { mutateAsync } = useBorrarEvento()

  async function borrarConfirmado(id: string) {
    try {
      await mutateAsync(id)
    } catch (error) {
      // Si ya no estaba, es lo que se quería.
      if (!(error instanceof ErrorDeDatos && error.motivo === 'no_existe')) {
        avisarFallo(error, 'No se pudo borrar el evento.', () => void borrarConfirmado(id))
        return
      }
    }
    toast('Borraste el evento.')
    alBorrar()
  }

  async function borrar(id: string) {
    const seguir = await confirmar({
      titulo: '¿Borrar este evento?',
      descripcion:
        'Se borra también lo que contestaste, y no se puede deshacer. Las comidas de ese día quedan.',
      accion: 'Borrar',
      destructivo: true,
    })
    if (seguir) await borrarConfirmado(id)
  }

  return { dialogo, borrar }
}
