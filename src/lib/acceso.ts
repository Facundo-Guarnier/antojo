import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'

/** ¿La cuenta puede usar Antojo? La cuenta es una para todas las apps: tener sesión no alcanza. */
export async function tengoAcceso(): Promise<boolean> {
  const { data, error } = await supabase.rpc('tengo_acceso')
  if (error) throw error
  return data === true
}

/** Es para la interfaz: a los datos los protegen los permisos de la base. */
export function useAcceso(usuarioId: string | undefined) {
  return useQuery({
    queryKey: ['acceso', usuarioId],
    queryFn: tengoAcceso,
    enabled: Boolean(usuarioId),
    staleTime: 5 * 60_000,
  })
}
