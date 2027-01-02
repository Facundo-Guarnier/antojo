const SIN_RESPUESTA = /fetch|network|load failed|timed? ?out|abort/i

/**
 * No hubo respuesta: sin señal, con el wifi de un lugar que no anda o con un pedido que venció. Un 401 o un 503 son una
 * respuesta, y no cuentan.
 */
export function esFalloDeRed(error: unknown): boolean {
  if (navigator.onLine === false) return true
  const { status, message } = (error ?? {}) as { status?: unknown; message?: unknown }
  return !status && typeof message === 'string' && SIN_RESPUESTA.test(message)
}
