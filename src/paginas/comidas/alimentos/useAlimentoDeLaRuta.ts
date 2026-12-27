import { useParams } from 'react-router-dom'
import { useAlimentos } from '@/datos/alimentos'

/**
 * Busca el alimento de la dirección. `esperando` mientras se vuelve a pedir la lista: uno recién guardado todavía no está,
 * y no es que no exista.
 */
export function useAlimentoDeLaRuta() {
  const { id } = useParams()
  const consulta = useAlimentos()
  const alimento = consulta.data?.find((a) => a.id === id)
  const esperando = consulta.data !== undefined && !alimento && consulta.isFetching
  return { consulta: esperando ? { ...consulta, data: undefined } : consulta, alimento }
}
