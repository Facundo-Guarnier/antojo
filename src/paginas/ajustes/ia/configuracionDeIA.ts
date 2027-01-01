import {
  nombreDelProveedor,
  useClavesIA,
  useModelosIA,
  type ClaveIA,
  type ModeloIA,
} from '@/datos/ia'
import { juntarConsultas } from '@/paginas/hoy/falloDeConsulta'

/** Las claves y los modelos, que siempre se miran juntos. */
export const useConfiguracionIA = () => juntarConsultas(useClavesIA(), useModelosIA())

export type EstadoDeLaIA =
  | { lista: true; modelo: ModeloIA }
  /** Qué falta hacer, en una frase. */
  | { lista: false; falta: string }

export function estadoDeLaIA([claves, modelos]: [ClaveIA[], ModeloIA[]]): EstadoDeLaIA {
  if (claves.length === 0 && modelos.length === 0) {
    return { lista: false, falta: 'Cargá tu clave de un proveedor y un modelo.' }
  }
  const modelo = modelos.find((m) => m.predeterminado)
  if (!modelo) {
    return {
      lista: false,
      falta: modelos.length > 0 ? 'Elegí qué modelo usar.' : 'Agregá un modelo.',
    }
  }
  return claves.some((c) => c.proveedor === modelo.proveedor)
    ? { lista: true, modelo }
    : {
        lista: false,
        falta: `Cargá tu clave de ${nombreDelProveedor(modelo.proveedor)}, el proveedor del modelo elegido.`,
      }
}
