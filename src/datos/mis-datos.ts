import { useQuery, useQueryClient } from '@tanstack/react-query'
import { claves } from '@/datos/claves'
import { base, exigir, exigirSinDatos, traerTodo } from '@/datos/cliente'
import { useCuenta, useEscritura } from '@/datos/escritura'
import { diaDeHoy } from '@/lib/dia'

/**
 * Todo lo propio, tabla por tabla y con todas las columnas (salvo las claves de IA), de a páginas. Del catálogo común van solo los alimentos y las
 * porciones que se usaron, para que el archivo se entienda sin la app.
 */
export async function exportarMisDatos(cuenta: string) {
  const [
    preferencias,
    alimentos,
    porciones,
    comidas,
    ingredientes,
    registros,
    registro_items,
    dias,
    sensaciones,
    objetivos,
    eventos,
    plan,
    tandas,
    tanda_items,
    listas,
    lista_items,
    modelos_ia,
    claves_ia,
  ] = await Promise.all([
    traerTodo((d, h) => base.from('preferencias').select('*').order('dueno').range(d, h)),
    traerTodo((d, h) =>
      base.from('alimentos').select('*').eq('dueno', cuenta).order('id').range(d, h)
    ),
    traerTodo((d, h) =>
      base
        .from('porciones')
        .select('*, alimento:alimentos!inner(nombre, dueno)')
        .eq('alimento.dueno', cuenta)
        .order('id')
        .range(d, h)
    ),
    traerTodo((d, h) => base.from('comidas').select('*').order('id').range(d, h)),
    traerTodo((d, h) =>
      base
        .from('ingredientes')
        .select(
          '*, alimento:alimentos!ingredientes_alimento_id_fkey(nombre, estado), porcion:porciones(nombre, gramos)'
        )
        .order('id')
        .range(d, h)
    ),
    traerTodo((d, h) => base.from('registros').select('*').order('id').range(d, h)),
    traerTodo((d, h) => base.from('registro_items').select('*').order('id').range(d, h)),
    traerTodo((d, h) => base.from('dias').select('*').order('dia').range(d, h)),
    traerTodo((d, h) => base.from('sensaciones').select('*').order('id').range(d, h)),
    traerTodo((d, h) => base.from('objetivos').select('*').order('id').range(d, h)),
    traerTodo((d, h) => base.from('eventos').select('*').order('id').range(d, h)),
    traerTodo((d, h) => base.from('plan').select('*').order('id').range(d, h)),
    traerTodo((d, h) => base.from('tandas').select('*').order('id').range(d, h)),
    traerTodo((d, h) => base.from('tanda_items').select('*').order('id').range(d, h)),
    traerTodo((d, h) => base.from('listas').select('*').order('dueno').range(d, h)),
    traerTodo((d, h) => base.from('lista_items').select('*').order('id').range(d, h)),
    traerTodo((d, h) => base.from('modelos_ia').select('*').order('id').range(d, h)),
    // De qué proveedores hay clave. Ni la clave cifrada ni en qué termina: el archivo no va cifrado.
    traerTodo((d, h) =>
      base
        .from('claves_ia')
        .select('proveedor, created_at, updated_at')
        .order('proveedor')
        .range(d, h)
    ),
  ])
  return {
    app: 'antojo' as const,
    formato: 1 as const,
    exportado_en: new Date().toISOString(),
    preferencias,
    alimentos,
    porciones,
    comidas,
    ingredientes,
    registros,
    registro_items,
    dias,
    sensaciones,
    objetivos,
    eventos,
    plan,
    tandas,
    tanda_items,
    listas,
    lista_items,
    modelos_ia,
    claves_ia,
  }
}
export type Exportacion = Awaited<ReturnType<typeof exportarMisDatos>>

/** Baja un JSON al dispositivo. */
export function descargarExportacion(datos: Exportacion): void {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(datos, null, 2)], { type: 'application/json' })
  )
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.download = `antojo-${diaDeHoy()}.json`
  enlace.click()
  // Al instante, algunos navegadores cancelan la descarga.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/** Junta todo y lo descarga. Si una parte falla no baja nada: un archivo incompleto parecería completo. */
export function useExportarMisDatos() {
  const cuenta = useCuenta()
  return useEscritura<void, Exportacion>(
    async () => {
      const datos = await exportarMisDatos(cuenta)
      descargarExportacion(datos)
      return datos
    },
    { invalida: () => [] }
  )
}

/**
 * Si alguna vez dio su consentimiento: puede tener datos cargados. La fila de preferencias se crea al darlo y solo se va
 * con «Borrar todo».
 */
export async function traerUsoAntojo(): Promise<boolean> {
  return (await exigir(base.from('preferencias').select('dueno').limit(1))).length > 0
}

export function useUsoAntojo() {
  return useQuery({
    queryKey: claves.usoAntojo(useCuenta()),
    queryFn: traerUsoAntojo,
    staleTime: 0,
  })
}

export async function borrarMisDatos(): Promise<void> {
  await exigirSinDatos(base.rpc('borrar_mis_datos'))
}

/** Borra todo lo propio, también el consentimiento: `Puertas` lo vuelve a pedir. La cuenta queda. No se puede deshacer. */
export function useBorrarMisDatos() {
  const consultas = useQueryClient()
  const cuenta = useCuenta()
  return useEscritura<void>(
    async () => {
      await borrarMisDatos()
      consultas.setQueryData(claves.consentimiento(cuenta), false)
      consultas.setQueryData(claves.usoAntojo(cuenta), false)
      consultas.removeQueries({ queryKey: claves.todo(cuenta) })
    },
    { invalida: (c) => [claves.todo(c)] }
  )
}
