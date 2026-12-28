/**
 * Relaciona lo que la persona escribió con el catálogo común. No guarda nada: la app muestra la propuesta y la persona confirma.
 *
 * POST { texto, modelo_id? } → { items: [{ texto, alimento_id, porcion_id, cantidad, gramos }], modelo }.
 * Al proveedor de IA van solo el texto y el catálogo común.
 */
import { leerEntorno } from '../_shared/entorno.ts'
import { interpretarComida } from './interpretar.ts'

Deno.serve((req) => interpretarComida(req, leerEntorno()))
