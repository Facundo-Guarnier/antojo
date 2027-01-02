import type { ItemDeLista } from '@/datos/lista'
import { comoTexto, separar } from '@/paginas/compras/secciones'
import { avisar } from '@/paginas/hoy/avisos'
import { toast } from '@/components/ui/sonner'

/** Manda lo que falta comprar como texto, con el menú del teléfono. Donde no lo hay, lo copia. */
export async function compartirLista(items: readonly ItemDeLista[]): Promise<void> {
  const text = comoTexto(separar(items))
  try {
    if (typeof navigator.share === 'function') {
      await navigator.share({ text })
      return
    }
    await navigator.clipboard.writeText(text)
    avisar('Copiaste la lista.')
  } catch (error) {
    // Cerrar el menú sin elegir nada no es un error.
    if ((error as Error | undefined)?.name === 'AbortError') return
    toast.error('No se pudo compartir la lista.')
  }
}
