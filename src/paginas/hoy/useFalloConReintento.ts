import { useState } from 'react'
import { falloDeConsulta, type EstadoDeConsulta } from '@/paginas/hoy/falloDeConsulta'

/**
 * Como `falloDeConsulta`, pero el fallo sigue mientras se reintenta: react-query lo borra al volver a pedir, y con él se
 * irían el aviso y el botón que se acaba de tocar. `de` es qué se pide, si el componente no se monta de nuevo al cambiarlo.
 */
export function useFalloConReintento(consulta: EstadoDeConsulta<unknown>, de = '') {
  const [fallada, setFallada] = useState<string | null>(null)
  const reintentando = consulta.data === undefined && falloDeConsulta(consulta) === null
  const fallo = falloDeConsulta(consulta) !== null || (reintentando && fallada === de)
  if (fallo !== (fallada === de)) setFallada(fallo ? de : null)
  return { fallo, reintentando }
}
