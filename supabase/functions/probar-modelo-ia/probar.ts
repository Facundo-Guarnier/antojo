import { esUuid } from '../_shared/base.ts'
import { ErrorDeFuncion, pedidoInvalido } from '../_shared/errores.ts'
import { interpretar, type AlimentoDelCatalogo } from '../_shared/interpretacion.ts'
import { prepararModelo } from '../_shared/modelo-ia.ts'
import { atender, type Entorno } from '../_shared/pedido.ts'

/** Inventado y mínimo: una prueba no manda nada de la persona. */
const CATALOGO: AlimentoDelCatalogo[] = [
  { id: 'manzana', nombre: 'Manzana', estado: 'crudo', porciones: [{ id: 'u', nombre: 'unidad' }] },
  { id: 'arroz', nombre: 'Arroz', estado: 'cocido', porciones: [{ id: 't', nombre: 'taza' }] },
]
const TEXTO = 'comí dos manzanas'

export const probarModeloIA = (req: Request, entorno: Entorno): Promise<Response> =>
  atender('probar-modelo-ia', req, entorno, async ({ sesion, cuerpo, signal }) => {
    if (!esUuid(cuerpo.id)) throw pedidoInvalido('Falta decir qué modelo probar.')
    const modelo = await prepararModelo(sesion, cuerpo.id, entorno.claveMaestra)

    const items = await interpretar(modelo, TEXTO, CATALOGO, signal)
    if (!items.some((i) => i.alimento_id === 'manzana' && i.cantidad === 2)) {
      throw new ErrorDeFuncion(
        'RESPUESTA_INVALIDA',
        502,
        'El modelo contestó, pero no entendió una comida simple. Probá con otro.'
      )
    }

    // Por el modelo también: si lo cambiaron mientras se probaba, esto ya no es de él.
    const [marcado] = await sesion.pedir(
      `modelos_ia?id=eq.${modelo.id}&dueno=eq.${sesion.dueno}&proveedor=eq.${modelo.proveedor}` +
        `&modelo=eq.${encodeURIComponent(modelo.modelo)}&select=id`,
      {
        metodo: 'PATCH',
        cuerpo: { probado_en: new Date().toISOString() },
        prefiere: 'return=representation',
      }
    )
    if (!marcado) {
      throw new ErrorDeFuncion('SIN_MODELO', 400, 'Ese modelo ya no está en tu lista.')
    }
    return { ok: true }
  })
