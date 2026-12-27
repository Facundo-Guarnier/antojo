import { useConfirmar } from '@/components/dialogo-confirmar'
import { toast } from '@/components/ui/sonner'
import { useArchivarAlimento, useBorrarAlimento, type Alimento } from '@/datos/alimentos'
import { ErrorDeDatos } from '@/datos/cliente'
import { avisarFallo } from '@/paginas/comidas/formulario/fallos'

/** Archivar, recuperar y borrar uno propio. Cada una devuelve si se hizo. */
export function useAccionesDeAlimento() {
  const [dialogo, confirmar] = useConfirmar()
  const { mutateAsync: guardarArchivado } = useArchivarAlimento()
  const { mutateAsync: borrarDeLaBase } = useBorrarAlimento()

  async function archivar(alimento: Alimento, archivado: boolean): Promise<boolean> {
    const { id, nombre } = alimento
    try {
      await guardarArchivado({ id, archivado })
    } catch (error) {
      avisarFallo(
        error,
        archivado ? `No se pudo archivar «${nombre}».` : `No se pudo recuperar «${nombre}».`,
        () => void archivar(alimento, archivado)
      )
      return false
    }
    if (archivado) {
      toast(`Archivaste «${nombre}».`, {
        action: { label: 'Deshacer', onClick: () => void archivar(alimento, false) },
      })
    } else {
      toast(`«${nombre}» volvió a tus alimentos.`)
    }
    return true
  }

  async function borrar(alimento: Alimento): Promise<boolean> {
    const { nombre } = alimento
    const seguir = await confirmar({
      titulo: `¿Borrar «${nombre}»?`,
      descripcion:
        'No se puede deshacer. Lo que ya registraste con él queda, pero no vas a poder repetirlo con un toque.',
      accion: 'Borrar',
      destructivo: true,
    })
    return seguir ? borrarConfirmado(alimento) : false
  }

  async function borrarConfirmado(alimento: Alimento): Promise<boolean> {
    const { id, nombre } = alimento
    try {
      await borrarDeLaBase(id)
      toast(`Borraste «${nombre}».`)
      return true
    } catch (error) {
      if (!(error instanceof ErrorDeDatos && error.motivo === 'en_uso')) {
        avisarFallo(error, `No se pudo borrar «${nombre}».`, () => void borrarConfirmado(alimento))
        return false
      }
    }
    if (alimento.archivado_en !== null) {
      toast(
        `«${nombre}» está en una comida habitual, quizás archivada. Para borrarlo, primero quitalo de ahí.`
      )
      return false
    }
    const conviene = await confirmar({
      titulo: `«${nombre}» está en una comida habitual`,
      descripcion:
        'Por eso no se puede borrar. Si lo archivás, deja de aparecer al buscar y la comida queda como está.',
      accion: 'Archivar',
    })
    return conviene ? archivar(alimento, true) : false
  }

  return { dialogo, archivar, borrar }
}
