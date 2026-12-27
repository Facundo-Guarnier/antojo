import { useQuery } from '@tanstack/react-query'
import { claves } from '@/datos/claves'
import { base, exigir, exigirSinDatos } from '@/datos/cliente'
import { useCuenta, useEscritura } from '@/datos/escritura'

export const GRUPOS_DE_SENSACIONES = ['energia', 'digestion', 'deseo'] as const
export type GrupoDeSensacion = (typeof GRUPOS_DE_SENSACIONES)[number]
export type ValorDeSensacion = 1 | 2 | 3 | 4 | 5

/** `null` = no se anotó. Todas son opcionales. */
export type Sensaciones = Record<GrupoDeSensacion, ValorDeSensacion | null>

export async function traerSensaciones(dia: string): Promise<Sensaciones> {
  const filas = await exigir(base.from('sensaciones').select('grupo, valor').eq('dia', dia))
  const sensaciones: Sensaciones = { energia: null, digestion: null, deseo: null }
  for (const { grupo, valor } of filas) {
    sensaciones[grupo as GrupoDeSensacion] = valor as ValorDeSensacion
  }
  return sensaciones
}

export function useSensaciones(dia: string) {
  return useQuery({
    queryKey: claves.sensacionesDelDia(useCuenta(), dia),
    queryFn: () => traerSensaciones(dia),
  })
}

export interface SensacionAGuardar {
  dia: string
  grupo: GrupoDeSensacion
  /** `null` la borra. */
  valor: ValorDeSensacion | null
}

export async function guardarSensacion({ dia, grupo, valor }: SensacionAGuardar): Promise<void> {
  await exigirSinDatos(
    valor === null
      ? base.from('sensaciones').delete().eq('dia', dia).eq('grupo', grupo)
      : base.from('sensaciones').upsert({ dia, grupo, valor }, { onConflict: 'dueno,dia,grupo' })
  )
}

export function useGuardarSensacion() {
  return useEscritura(guardarSensacion, {
    invalida: (c) => [claves.sensaciones(c)],
    enSerie: 'sensaciones',
  })
}
