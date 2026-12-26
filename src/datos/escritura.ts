import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { useRef } from 'react'
import { useSesion } from '@/lib/sesion'

/** La cuenta con sesión. Los hooks de datos van adentro de `Puertas`, donde siempre hay una. */
export function useCuenta(): string {
  const { usuario } = useSesion()
  if (!usuario)
    throw new Error('Los hooks de datos necesitan una sesión: van adentro de <Puertas>.')
  return usuario.id
}

interface Opciones {
  /** Qué queda viejo. Se vuelve a pedir también si falló: la escritura pudo llegar y perderse la respuesta. */
  invalida: (cuenta: string) => QueryKey[]
  /** Las del mismo nombre van de a una, en orden: la última que se tocó es la que queda. */
  enSerie?: string
}

/** Una escritura. Sin conexión falla enseguida, en vez de quedar en pausa con el botón girando. */
export function useEscritura<E = void, R = void>(
  escribir: (entrada: E) => Promise<R>,
  { invalida, enSerie }: Opciones
) {
  const consultas = useQueryClient()
  const cuenta = useCuenta()
  return useMutation<R, Error, E>({
    mutationFn: (entrada) => escribir(entrada),
    networkMode: 'always',
    scope: enSerie ? { id: enSerie } : undefined,
    onSettled: () => {
      for (const queryKey of invalida(cuenta)) void consultas.invalidateQueries({ queryKey })
    },
  })
}

export const nuevoId = (): string => crypto.randomUUID()

export interface Intento {
  id: string
  /** Cuándo se intentó por primera vez. Un reintento conserva la hora. */
  en: Date
}

/**
 * Un intento por contenido: reintentar lo mismo (o tocar dos veces) usa el mismo `id`, y la base no lo duplica. Si cambia
 * el contenido, o después de guardarlo, el `id` es otro.
 */
export async function conIntento<R>(
  abiertos: Map<string, Intento>,
  contenido: unknown,
  escribir: (intento: Intento) => Promise<R>
): Promise<R> {
  const huella = JSON.stringify(contenido)
  const intento = abiertos.get(huella) ?? { id: nuevoId(), en: new Date() }
  abiertos.set(huella, intento)
  const resultado = await escribir(intento)
  abiertos.delete(huella)
  return resultado
}

export function useIntentos() {
  const abiertos = useRef(new Map<string, Intento>())
  return <R>(contenido: unknown, escribir: (intento: Intento) => Promise<R>) =>
    conIntento(abiertos.current, contenido, escribir)
}
