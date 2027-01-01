import { useCallback, useRef, useState } from 'react'
import type { ControlDeLaLista } from '@/components/alimentos/ListaDeAlimentos'
import type { ListaEnEdicion } from '@/components/alimentos/useListaDeAlimentos'
import { DialogoDeAlimento } from '@/paginas/comidas/alimentos/DialogoDeAlimento'

/**
 * «¿No está? Crear alimento» sin salir de la hoja: al guardarlo entra en la lista y se sigue buscando. `dialogo` va fuera
 * de cualquier `<form>`: si no, guardar el alimento también enviaría el de afuera.
 */
export function useCrearAlimento(lista: Pick<ListaEnEdicion, 'agregar'>) {
  const control = useRef<ControlDeLaLista>(null)
  /** Lo que se buscaba. `null` con el diálogo cerrado. */
  const [buscado, setBuscado] = useState<string | null>(null)
  const cerrar = useCallback(() => setBuscado(null), [])
  const dialogo = (
    <DialogoDeAlimento
      abierto={buscado !== null}
      nombre={buscado ?? ''}
      onCerrar={cerrar}
      onGuardado={lista.agregar}
      onVolver={() => control.current?.volverAlBuscador()}
    />
  )
  return { control, crear: setBuscado, abierto: buscado !== null, dialogo }
}
