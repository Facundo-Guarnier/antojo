/**
 * Comprueba que un modelo contesta en el formato que usa `interpretar-comida`. Una llamada, que paga la clave de la persona.
 *
 * POST { id } (fila de `antojo.modelos_ia`) → { ok: true }, y marca `probado_en`.
 */
import { leerEntorno } from '../_shared/entorno.ts'
import { probarModeloIA } from './probar.ts'

Deno.serve((req) => probarModeloIA(req, leerEntorno()))
