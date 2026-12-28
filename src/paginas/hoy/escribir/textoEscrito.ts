import { createContext, useContext } from 'react'

export interface TextoEscrito {
  texto: string
  escribir: (texto: string) => void
}

export const TextoEscritoContexto = createContext<TextoEscrito | null>(null)

export function useTextoEscrito(): TextoEscrito {
  const escrito = useContext(TextoEscritoContexto)
  if (!escrito) throw new Error('useTextoEscrito necesita un <ProveedorDeTextoEscrito> más arriba.')
  return escrito
}
