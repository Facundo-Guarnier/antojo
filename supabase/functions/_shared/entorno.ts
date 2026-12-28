/**
 * Lo que las functions leen del servidor. El único módulo compartido que toca `Deno`: lo importan solo los `index.ts`, así
 * el resto se prueba con vitest. Los nombres van literales: el despliegue los busca en el código.
 */
import type { Entorno } from './pedido.ts'

/** Los sitios que pueden llamar a las functions, sin barra final. `localhost` entra solo en el stack local. */
const ORIGENES: readonly string[] = ['https://antojo.guarnold.com.ar']

export const leerEntorno = (): Entorno => ({
  url: Deno.env.get('SUPABASE_URL') ?? '',
  claveAnonima: Deno.env.get('SUPABASE_ANON_KEY') ?? '',
  claveMaestra: Deno.env.get('ANTOJO_CLAVE_MAESTRA_IA') ?? '',
  origenes: ORIGENES,
})
