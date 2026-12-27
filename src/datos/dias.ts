import { useQuery } from '@tanstack/react-query'
import { claves } from '@/datos/claves'
import { base, exigirSinDatos, type Fila } from '@/datos/cliente'
import { useCuenta, useEscritura } from '@/datos/escritura'

/** El cierre de un día. */
export type Dia = Pick<Fila<'dias'>, 'dia' | 'completo' | 'sueno_horas' | 'sueno_calidad' | 'notas'>

/** Si todavía no se anotó nada, un día vacío y sin completar. */
export async function traerDia(dia: string): Promise<Dia> {
  const fila = await exigirSinDatos(
    base
      .from('dias')
      .select('dia, completo, sueno_horas, sueno_calidad, notas')
      .eq('dia', dia)
      .maybeSingle()
  )
  return fila ?? { dia, completo: false, sueno_horas: null, sueno_calidad: null, notas: null }
}

export function useDia(dia: string) {
  return useQuery({ queryKey: claves.dia(useCuenta(), dia), queryFn: () => traerDia(dia) })
}

export type CambiosDelDia = Pick<Dia, 'dia'> & Partial<Omit<Dia, 'dia'>>

/** Guarda solo lo que se le pasa: lo demás queda como estaba. `null` borra el dato. */
export async function guardarDia(cambios: CambiosDelDia): Promise<void> {
  const { dia, completo, sueno_horas, sueno_calidad, notas } = cambios
  await exigirSinDatos(
    base
      .from('dias')
      .upsert({ dia, completo, sueno_horas, sueno_calidad, notas }, { onConflict: 'dueno,dia' })
  )
}

export function useGuardarDia() {
  return useEscritura(guardarDia, { invalida: (c) => [claves.dias(c)], enSerie: 'dias' })
}
