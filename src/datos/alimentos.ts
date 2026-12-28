import { useQuery } from '@tanstack/react-query'
import { useCallback } from 'react'
import { claves } from '@/datos/claves'
import { base, exigirAlguna, exigirSinDatos, traerTodo, type Fila } from '@/datos/cliente'
import type { PARA_EDITAR } from '@/datos/paraEditar'
import { useCuenta, useEscritura } from '@/datos/escritura'
import type { Nutrientes } from '@/lib/nutricion'

export type EstadoDelAlimento = 'crudo' | 'cocido' | 'listo'
export type OrigenDelAlimento = 'usda_sr' | 'usda_fndds' | 'etiqueta' | 'manual'

/** Va siempre al lado del nombre: 100 g de arroz crudo y cocido no son lo mismo. */
export const ETIQUETA_DEL_ESTADO: Record<EstadoDelAlimento, string> = {
  crudo: 'Crudo',
  cocido: 'Cocido',
  listo: 'Listo para comer',
}

export type Porcion = Pick<
  Fila<'porciones'>,
  'id' | 'nombre' | 'gramos' | 'orden' | 'predeterminada'
>

/** Nutrientes por 100 g. `dueno` null = catálogo común, que no se edita. */
export type Alimento = Pick<
  Fila<'alimentos'>,
  'id' | 'dueno' | 'nombre' | 'sinonimos' | 'archivado_en'
> &
  Nutrientes & {
    estado: EstadoDelAlimento
    origen: OrigenDelAlimento
    revision: 'sin_revisar' | 'revisado'
    porciones: Porcion[]
  }

export const COLUMNAS_DEL_ALIMENTO =
  'id, dueno, nombre, sinonimos, archivado_en, estado, origen, revision, kcal, proteinas_g, carbohidratos_g, grasas_g, fibra_g, sodio_mg, calcio_mg, hierro_mg'

export const esPropio = (alimento: Pick<Alimento, 'dueno'>) => alimento.dueno !== null

async function leerAlimentos(archivados: boolean): Promise<Alimento[]> {
  const filas = await traerTodo((desde, hasta) => {
    const todos = base
      .from('alimentos')
      .select(
        `${COLUMNAS_DEL_ALIMENTO}, porciones(id, nombre, gramos, orden, predeterminada)` as const
      )
    // Una baja del catálogo común no la archivó la persona, ni la puede recuperar.
    const estos = archivados
      ? todos.not('archivado_en', 'is', null).not('dueno', 'is', null)
      : todos.is('archivado_en', null)
    return estos
      .order('nombre')
      .order('id')
      .order('orden', { referencedTable: 'porciones' })
      .order('id', { referencedTable: 'porciones' })
      .range(desde, hasta)
  })
  return filas as Alimento[]
}

/** Catálogo y propios, sin los archivados, con sus porciones. */
export const traerAlimentos = () => leerAlimentos(false)
/** Solo los propios. */
export const traerAlimentosArchivados = () => leerAlimentos(true)

/** Sin acentos ni mayúsculas. La ñ también se busca como n. */
export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

/** Cuanto menor, mejor: el nombre pesa más que un sinónimo, y empezar igual más que aparecer. `null` = no coincide. */
function puntaje({ nombre, sinonimos }: Alimento, buscado: string, palabras: string[]) {
  const n = normalizar(nombre)
  const s = sinonimos.map(normalizar)
  const todo = [n, ...s].flatMap((t) => t.split(' '))
  if (!palabras.every((p) => todo.some((t) => t.startsWith(p)))) {
    return [n, ...s].some((t) => t.includes(buscado)) ? 4 : null
  }
  if (n.startsWith(buscado)) return 0
  if (s.includes(buscado)) return 1
  if (palabras.every((p) => n.split(' ').some((t) => t.startsWith(p)))) return 2
  return 3
}

/** Los que coinciden con todas las palabras, de mejor a peor. Sin texto, todos en su orden. */
export function buscarAlimentos(alimentos: readonly Alimento[], texto: string): Alimento[] {
  const buscado = normalizar(texto)
  if (!buscado) return [...alimentos]
  const palabras = buscado.split(' ')
  return alimentos
    .map((alimento) => ({ alimento, puntos: puntaje(alimento, buscado, palabras) }))
    .filter((r): r is { alimento: Alimento; puntos: number } => r.puntos !== null)
    .sort((a, b) => a.puntos - b.puntos)
    .map((r) => r.alimento)
}

/** El catálogo casi no cambia, y lo propio se invalida al guardarlo. */
const VIGENCIA = 60 * 60_000

export function useAlimentos(opciones?: typeof PARA_EDITAR) {
  return useQuery({
    queryKey: claves.alimentos(useCuenta()),
    queryFn: traerAlimentos,
    staleTime: VIGENCIA,
    ...opciones,
  })
}

/** Los que se archivaron, para recuperarlos o borrarlos. */
export function useAlimentosArchivados() {
  return useQuery({
    queryKey: claves.alimentosArchivados(useCuenta()),
    queryFn: traerAlimentosArchivados,
  })
}

/** Busca en lo ya descargado, sin ir a la base por cada letra. */
export function useBuscarAlimentos(texto: string) {
  return useQuery({
    queryKey: claves.alimentos(useCuenta()),
    queryFn: traerAlimentos,
    staleTime: VIGENCIA,
    select: useCallback((alimentos: Alimento[]) => buscarAlimentos(alimentos, texto), [texto]),
  })
}

export type AlimentoAGuardar = Nutrientes & {
  /** `nuevoId()` una vez al abrir el formulario, o el del alimento que se edita. */
  id: string
  nombre: string
  sinonimos: string[]
  estado: EstadoDelAlimento
  origen: 'etiqueta' | 'manual'
  /** La lista entera: la porción que no está se borra. `id` con `nuevoId()` si es nueva. */
  porciones: Omit<Porcion, 'orden'>[]
}

/** Crea o cambia uno propio. Son varias escrituras: si se corta a mitad, repetir con los mismos `id` lo completa. */
export async function guardarAlimento({ porciones, ...a }: AlimentoAGuardar): Promise<void> {
  await exigirSinDatos(
    base.from('alimentos').upsert({
      id: a.id,
      nombre: a.nombre,
      sinonimos: a.sinonimos,
      estado: a.estado,
      origen: a.origen,
      kcal: a.kcal,
      proteinas_g: a.proteinas_g,
      carbohidratos_g: a.carbohidratos_g,
      grasas_g: a.grasas_g,
      fibra_g: a.fibra_g,
      sodio_mg: a.sodio_mg,
      calcio_mg: a.calcio_mg,
      hierro_mg: a.hierro_mg,
    })
  )
  if (porciones.length > 0) {
    await exigirSinDatos(
      base.from('porciones').upsert(
        porciones.map(({ id, nombre, gramos, predeterminada }, orden) => ({
          id,
          nombre,
          gramos,
          predeterminada,
          orden,
          alimento_id: a.id,
        }))
      )
    )
  }
  const sobrantes = base.from('porciones').delete().eq('alimento_id', a.id)
  await exigirSinDatos(
    porciones.length > 0
      ? sobrantes.not('id', 'in', `(${porciones.map((p) => p.id).join(',')})`)
      : sobrantes
  )
}

export async function archivarAlimento(entrada: { id: string; archivado: boolean }): Promise<void> {
  await exigirAlguna(
    base
      .from('alimentos')
      .update({ archivado_en: entrada.archivado ? new Date().toISOString() : null })
      .eq('id', entrada.id)
      .select('id')
  )
}

export async function borrarAlimento(id: string): Promise<void> {
  await exigirAlguna(base.from('alimentos').delete().eq('id', id).select('id'))
}

/** El plan calcula con los valores de cada alimento. */
const invalida = (c: string) => [claves.alimentos(c), claves.comidas(c), claves.plan(c)]

export const useGuardarAlimento = () => useEscritura(guardarAlimento, { invalida })
export const useArchivarAlimento = () => useEscritura(archivarAlimento, { invalida })
/** Tira `motivo: 'en_uso'` si está en una comida habitual: hay que archivarlo. */
export const useBorrarAlimento = () =>
  useEscritura(borrarAlimento, {
    // Lo registrado con él queda, pero ya no se puede repetir.
    invalida: (c) => [...invalida(c), claves.registros(c), claves.recientes(c)],
  })
