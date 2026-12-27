import { useQueryClient } from '@tanstack/react-query'
import { claves } from '@/datos/claves'
import { base, errorPropio, exigir, exigirSinDatos } from '@/datos/cliente'
import { useCuenta, useEscritura } from '@/datos/escritura'
import { VERSION_DEL_CONSENTIMIENTO, type FuenteDeConsentimiento } from '@/lib/consentimiento'

export const consentimientoEnLaBase: FuenteDeConsentimiento = {
  leer: () => exigir(base.rpc('consintio')),
  aceptar: async () => {
    // Con otra versión vigente se guardaría la aceptación de un texto que no es el que se mostró.
    const vigente = await exigir(base.rpc('consentimiento_version_vigente'))
    if (vigente !== VERSION_DEL_CONSENTIMIENTO) throw errorPropio('version_desactualizada')
    await exigirSinDatos(
      base.from('preferencias').upsert({ consentimiento_version: vigente }, { onConflict: 'dueno' })
    )
  },
}

export async function retirarConsentimiento(): Promise<void> {
  await exigirSinDatos(
    base.from('preferencias').upsert({ consentimiento_version: null }, { onConflict: 'dueno' })
  )
}

/** Lo retira sin borrar nada. `Puertas` vuelve a mostrar la pantalla de consentimiento. */
export function useRetirarConsentimiento() {
  const consultas = useQueryClient()
  const cuenta = useCuenta()
  return useEscritura<void>(
    async () => {
      await retirarConsentimiento()
      consultas.setQueryData(claves.consentimiento(cuenta), false)
    },
    { invalida: (c) => [claves.preferencias(c)] }
  )
}
