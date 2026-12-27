import { useQuery } from '@tanstack/react-query'
import { useCallback } from 'react'
import { claves } from '@/datos/claves'
import { base, exigirAlguna, exigirSinDatos, traerTodo, type Fila } from '@/datos/cliente'
import { useCuenta, useEscritura } from '@/datos/escritura'
import type { PARA_EDITAR } from '@/datos/paraEditar'
import type { NutrienteConObjetivo } from '@/lib/nutricion'

/** Metas cargadas a mano. `null` = sin meta para ese nutriente. */
export type Objetivo = Pick<Fila<'objetivos'>, 'id' | 'vigente_desde' | NutrienteConObjetivo>

/** Del más nuevo al más viejo. */
export function traerObjetivos(): Promise<Objetivo[]> {
  return traerTodo((desde, hasta) =>
    base
      .from('objetivos')
      .select('id, vigente_desde, kcal, proteinas_g, carbohidratos_g, grasas_g, fibra_g')
      .order('vigente_desde', { ascending: false })
      .order('id')
      .range(desde, hasta)
  )
}

/** El que valía ese día: el último que empezó ese día o antes. */
export function objetivoVigente(objetivos: readonly Objetivo[], dia: string): Objetivo | null {
  return objetivos.reduce<Objetivo | null>(
    (mejor, o) =>
      o.vigente_desde <= dia && (!mejor || o.vigente_desde > mejor.vigente_desde) ? o : mejor,
    null
  )
}

export function useObjetivos(opciones?: typeof PARA_EDITAR) {
  return useQuery({
    queryKey: claves.objetivos(useCuenta()),
    queryFn: traerObjetivos,
    ...opciones,
  })
}

/** `data` es null si ese día no había ninguno. */
export function useObjetivoVigente(dia: string) {
  return useQuery({
    queryKey: claves.objetivos(useCuenta()),
    queryFn: traerObjetivos,
    select: useCallback((objetivos: Objetivo[]) => objetivoVigente(objetivos, dia), [dia]),
  })
}

export type ObjetivoAGuardar = Omit<Objetivo, 'id'>

/** Uno por fecha: si ya hay uno que empieza ese día, lo reemplaza entero. */
export async function guardarObjetivo(objetivo: ObjetivoAGuardar): Promise<void> {
  const { vigente_desde, kcal, proteinas_g, carbohidratos_g, grasas_g, fibra_g } = objetivo
  await exigirSinDatos(
    base
      .from('objetivos')
      .upsert(
        { vigente_desde, kcal, proteinas_g, carbohidratos_g, grasas_g, fibra_g },
        { onConflict: 'dueno,vigente_desde' }
      )
  )
}

export async function borrarObjetivo(id: string): Promise<void> {
  await exigirAlguna(base.from('objetivos').delete().eq('id', id).select('id'))
}

const invalida = (c: string) => [claves.objetivos(c)]

export const useGuardarObjetivo = () => useEscritura(guardarObjetivo, { invalida })
export const useBorrarObjetivo = () => useEscritura(borrarObjetivo, { invalida })
