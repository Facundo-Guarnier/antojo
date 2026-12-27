import { useMemo, useReducer } from 'react'
import {
  ingredientesDe,
  itemsDe,
  reducirLista,
  totalesDeRenglones,
  type IngredienteAGuardar,
  type Renglon,
} from '@/components/alimentos/renglones'
import type { Alimento } from '@/datos/alimentos'
import { nuevoId } from '@/datos/escritura'
import type { ItemARegistrar } from '@/datos/registros'
import type { Totales } from '@/lib/nutricion'

export interface ListaEnEdicion {
  renglones: Renglon[]
  /** Lo último que se agregó o quitó, en una frase. */
  aviso: string
  /** Para `useRegistrarComida`. `null` si la lista está vacía o alguna cantidad no sirve: no se puede registrar. */
  items: ItemARegistrar[] | null
  /** Para `useGuardarComida`, con la misma regla. */
  ingredientes: IngredienteAGuardar[] | null
  /** Vista previa. Lo que se guarda lo calcula la base. */
  totales: Totales
  /** Si el alimento ya está, le suma una porción. */
  agregar: (alimento: Alimento) => void
  escribirCantidad: (clave: string, texto: string) => void
  /** Media porción o 10 g, para arriba o para abajo. */
  darPaso: (clave: string, sentido: 1 | -1) => void
  /** `EN_GRAMOS` o la clave de una porción del renglón. */
  elegirMedida: (clave: string, medida: string) => void
  quitar: (clave: string) => void
  /** Cambia la lista entera. `[]` la vacía. */
  reemplazar: (renglones: Renglon[]) => void
}

/** La lista de alimentos con cantidades que se está armando. No lee ni guarda nada. */
export function useListaDeAlimentos(iniciales: Renglon[] = []): ListaEnEdicion {
  const [{ renglones, aviso }, despachar] = useReducer(reducirLista, {
    renglones: iniciales,
    aviso: '',
  })
  const acciones = useMemo(
    () => ({
      agregar: (alimento: Alimento) => despachar({ tipo: 'agregar', alimento, clave: nuevoId() }),
      escribirCantidad: (clave: string, texto: string) =>
        despachar({ tipo: 'escribir', clave, texto }),
      darPaso: (clave: string, sentido: 1 | -1) => despachar({ tipo: 'paso', clave, sentido }),
      elegirMedida: (clave: string, medida: string) => despachar({ tipo: 'medida', clave, medida }),
      quitar: (clave: string) => despachar({ tipo: 'quitar', clave }),
      reemplazar: (nuevos: Renglon[]) => despachar({ tipo: 'reemplazar', renglones: nuevos }),
    }),
    []
  )
  return useMemo(
    () => ({
      renglones,
      aviso,
      items: itemsDe(renglones),
      ingredientes: ingredientesDe(renglones),
      totales: totalesDeRenglones(renglones),
      ...acciones,
    }),
    [renglones, aviso, acciones]
  )
}
