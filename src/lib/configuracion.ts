/**
 * Las variables de Supabase, revisadas en un solo lugar. Si faltan, la app no se rompe al cargar: `App` muestra
 * `PantallaSinConfigurar` con lo que hay que completar.
 */
const VARIABLES = {
  VITE_SUPABASE_URL: import.meta.env.VITE_SUPABASE_URL as string | undefined,
  VITE_SUPABASE_PUBLISHABLE_KEY: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as
    string | undefined,
}

export type VariableDeSupabase = keyof typeof VARIABLES

/** Qué variables faltan o no sirven. Una URL que no es `http(s)` cuenta como faltante. */
export function variablesFaltantes(
  variables: Record<VariableDeSupabase, string | undefined>
): VariableDeSupabase[] {
  return (Object.keys(variables) as VariableDeSupabase[]).filter((nombre) => {
    const valor = variables[nombre]?.trim()
    if (!valor) return true
    return nombre === 'VITE_SUPABASE_URL' && !/^https?:\/\/[^\s<>]+$/.test(valor)
  })
}

export const VARIABLES_FALTANTES = variablesFaltantes(VARIABLES)

const configurada = VARIABLES_FALTANTES.length === 0

/** Sin configurar apuntan a un dominio que no existe: `createClient` tira con una URL vacía. */
export const SUPABASE_URL = configurada
  ? VARIABLES.VITE_SUPABASE_URL!.trim()
  : 'https://sin-configurar.invalid'
export const SUPABASE_CLAVE = configurada
  ? VARIABLES.VITE_SUPABASE_PUBLISHABLE_KEY!.trim()
  : 'sin-configurar'
