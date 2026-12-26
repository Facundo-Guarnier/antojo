import { createClient } from '@supabase/supabase-js'
import { SUPABASE_CLAVE, SUPABASE_URL } from '@/lib/configuracion'
import { sesionCentral } from '@/lib/sesion-central'

/**
 * El cliente de Supabase, sobre el esquema `antojo`.
 *
 * En modo central el pase lo da Guarnold ID (10 minutos, solo en memoria) y supabase-js no maneja sesión: ahí
 * `supabase.auth` no funciona. Para todo lo de la sesión se usa `@/lib/auth`.
 */
export const supabase = createClient(SUPABASE_URL, SUPABASE_CLAVE, {
  db: { schema: 'antojo' },
  ...(sesionCentral ? { accessToken: () => sesionCentral!.obtenerToken() } : {}),
})
