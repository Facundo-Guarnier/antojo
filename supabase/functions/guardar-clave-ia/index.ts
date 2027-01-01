/**
 * Cifra y guarda la clave de un proveedor de IA. Nunca la devuelve ni la registra.
 *
 * POST { proveedor, clave } → { proveedor, pista }. Escribe `antojo.claves_ia` con el pase de la persona.
 */
import { leerEntorno } from '../_shared/entorno.ts'
import { guardarClaveIA } from './guardar.ts'

Deno.serve((req) => guardarClaveIA(req, leerEntorno()))
