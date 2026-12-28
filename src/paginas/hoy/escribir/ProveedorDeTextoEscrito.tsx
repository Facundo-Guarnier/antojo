import { useMemo, useState, type ReactNode } from 'react'
import { TextoEscritoContexto } from '@/paginas/hoy/escribir/textoEscrito'

/**
 * Lo que se escribió en «Escribir», para que ir a Ajustes a arreglar la clave no lo pierda. Solo en memoria. Va adentro de
 * `Puertas`: al cerrar la sesión o cambiar de cuenta se desmonta, y el texto se va con él.
 */
export function ProveedorDeTextoEscrito({ children }: { children: ReactNode }) {
  const [texto, escribir] = useState('')
  const escrito = useMemo(() => ({ texto, escribir }), [texto])
  return <TextoEscritoContexto.Provider value={escrito}>{children}</TextoEscritoContexto.Provider>
}
