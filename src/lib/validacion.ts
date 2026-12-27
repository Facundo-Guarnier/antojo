import { z } from 'zod'

/**
 * Zod se importa siempre de acá. Por defecto prueba si puede generar código con `new Function`, y la CSP publicada
 * (`script-src 'self'`) lo bloquea y lo informa como una violación. Sin eso valida igual.
 */
z.config({ jitless: true })

export { z }
