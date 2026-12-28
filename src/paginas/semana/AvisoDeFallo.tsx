import type { ComponentProps } from 'react'
import { AvisoConReintento } from '@/paginas/hoy/AvisoConReintento'
import { ID_DE_LA_ZONA } from '@/paginas/hoy/volverElFoco'

/** Algo secundario no se pudo traer: se dice en una línea y lo demás se sigue usando. */
export function AvisoDeFallo(
  props: Omit<ComponentProps<typeof AvisoConReintento>, 'destino' | 'className'>
) {
  return (
    <AvisoConReintento
      {...props}
      className="text-m3-body-md"
      destino={() => document.getElementById(ID_DE_LA_ZONA)}
    />
  )
}
