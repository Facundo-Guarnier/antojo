import { useQuery } from '@tanstack/react-query'
import { claves } from '@/datos/claves'
import { base, exigirSinDatos, type Fila } from '@/datos/cliente'
import { useCuenta, useEscritura } from '@/datos/escritura'

export type Preferencias = Pick<
  Fila<'preferencias'>,
  'ocultar_numeros' | 'consentimiento_version' | 'consentimiento_en'
>

export async function traerPreferencias(): Promise<Preferencias> {
  const fila = await exigirSinDatos(
    base
      .from('preferencias')
      .select('ocultar_numeros, consentimiento_version, consentimiento_en')
      .maybeSingle()
  )
  return fila ?? { ocultar_numeros: false, consentimiento_version: null, consentimiento_en: null }
}

export async function guardarPreferencias(
  cambios: Pick<Preferencias, 'ocultar_numeros'>
): Promise<void> {
  const { ocultar_numeros } = cambios
  await exigirSinDatos(
    base.from('preferencias').upsert({ ocultar_numeros }, { onConflict: 'dueno' })
  )
}

export function usePreferencias() {
  return useQuery({ queryKey: claves.preferencias(useCuenta()), queryFn: traerPreferencias })
}

export function useGuardarPreferencias() {
  return useEscritura(guardarPreferencias, {
    invalida: (c) => [claves.preferencias(c)],
    enSerie: 'preferencias',
  })
}
