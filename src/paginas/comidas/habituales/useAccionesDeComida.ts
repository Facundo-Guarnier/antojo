import { useConfirmar } from '@/components/dialogo-confirmar'
import { toast } from '@/components/ui/sonner'
import { esReceta, useArchivarComida, useBorrarComida, type Comida } from '@/datos/comidas'
import { avisarFallo } from '@/paginas/comidas/formulario/fallos'

/** Archivar, recuperar y borrar una habitual o una receta. Cada una devuelve si se hizo. */
export function useAccionesDeComida() {
  const [dialogo, confirmar] = useConfirmar()
  const { mutateAsync: guardarArchivada } = useArchivarComida()
  const { mutateAsync: borrarDeLaBase } = useBorrarComida()

  async function archivar(comida: Comida, archivada: boolean): Promise<boolean> {
    const { id, nombre } = comida
    try {
      await guardarArchivada({ id, archivada })
    } catch (error) {
      avisarFallo(
        error,
        archivada ? `No se pudo archivar «${nombre}».` : `No se pudo recuperar «${nombre}».`,
        () => void archivar(comida, archivada)
      )
      return false
    }
    if (archivada) {
      toast(`Archivaste «${nombre}».`, {
        action: { label: 'Deshacer', onClick: () => void archivar(comida, false) },
      })
    } else {
      toast(`«${nombre}» volvió a tus ${esReceta(comida) ? 'recetas' : 'habituales'}.`)
    }
    return true
  }

  async function borrar(comida: Comida): Promise<boolean> {
    const seguir = await confirmar({
      titulo: `¿Borrar «${comida.nombre}»?`,
      descripcion: 'No se puede deshacer. Lo que ya registraste con ella queda.',
      accion: 'Borrar',
      destructivo: true,
    })
    return seguir ? borrarConfirmada(comida) : false
  }

  async function borrarConfirmada(comida: Comida): Promise<boolean> {
    const { id, nombre } = comida
    try {
      await borrarDeLaBase(id)
    } catch (error) {
      avisarFallo(error, `No se pudo borrar «${nombre}».`, () => void borrarConfirmada(comida))
      return false
    }
    toast(`Borraste «${nombre}».`)
    return true
  }

  return { dialogo, archivar, borrar }
}
