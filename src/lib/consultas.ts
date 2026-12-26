import { QueryClient } from '@tanstack/react-query'

/** Un «no» de la base no cambia por insistir: sin permiso, pase vencido o fila que no existe. */
function esDefinitivo(error: unknown): boolean {
  const { status, code } = (error ?? {}) as { status?: number; code?: string }
  if (status !== undefined && status >= 400 && status < 500 && status !== 429) return true
  return code === '42501' || code === 'PGRST116' || /^PGRST3/.test(code ?? '')
}

export function crearClienteDeConsultas(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 5 * 60_000,
        refetchOnWindowFocus: false,
        retry: (intentos, error) => !esDefinitivo(error) && intentos < 2,
      },
      // Reintentar a ciegas una escritura que perdió la respuesta la duplica.
      mutations: { retry: false },
    },
  })
}

/** Uno para toda la app. Lo vacía `ProveedorSesion` cuando cambia o se cierra la cuenta. */
export const clienteDeConsultas = crearClienteDeConsultas()
