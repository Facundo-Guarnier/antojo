import { useCallback, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/**
 * Mantiene montada la pantalla cuando el shell cambia de forma.
 *
 * `AppShell` usa un árbol distinto con barra inferior que con rail: al girar el teléfono, React desmontaría la pantalla
 * y se perdería lo que se está escribiendo. Acá la pantalla vive en un nodo propio y lo que cambia de lugar es ese nodo.
 *
 * Devuelve el hueco, que va adentro del shell, y el contenido, que va después de él.
 */
export function useContenidoEstable(pantalla: ReactNode): [hueco: ReactNode, contenido: ReactNode] {
  const [nodo] = useState(() => {
    const div = document.createElement('div')
    div.style.display = 'contents'
    return div
  })
  const colgar = useCallback((hueco: HTMLDivElement | null) => hueco?.append(nodo), [nodo])
  return [
    <div key="hueco" ref={colgar} className="contents" />,
    createPortal(pantalla, nodo, 'pantalla'),
  ]
}
