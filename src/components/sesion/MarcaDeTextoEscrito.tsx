import { useContext } from 'react'
import { TextoEscritoContexto } from '@/paginas/hoy/escribir/textoEscrito'

/** El texto de «Escribir» vive solo en memoria aunque la hoja esté cerrada: recargar lo perdería. Lo mira `estaEscribiendo`. */
export function MarcaDeTextoEscrito() {
  const escrito = useContext(TextoEscritoContexto)
  return escrito?.texto.trim() ? <span hidden data-sin-guardar="true" /> : null
}
