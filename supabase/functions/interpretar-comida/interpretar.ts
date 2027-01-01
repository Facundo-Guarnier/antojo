import { esUuid, type Sesion } from '../_shared/base.ts'
import { ErrorDeFuncion, errorInterno } from '../_shared/errores.ts'
import {
  interpretar,
  LARGO_DEL_TEXTO,
  type AlimentoDelCatalogo,
} from '../_shared/interpretacion.ts'
import { prepararModelo } from '../_shared/modelo-ia.ts'
import { atender, type Entorno } from '../_shared/pedido.ts'

/** Menos que el tope de filas de PostgREST: una página corta es la última. */
const PAGINA = 500

/** Solo el catálogo común: los alimentos de la persona no salen de la app. */
export async function leerCatalogo(sesion: Sesion): Promise<AlimentoDelCatalogo[]> {
  const catalogo: AlimentoDelCatalogo[] = []
  for (;;) {
    const pagina = await sesion.pedir(
      'alimentos?select=id,nombre,estado,porciones(id,nombre)&dueno=is.null&archivado_en=is.null' +
        `&order=nombre,id&porciones.order=orden,id&limit=${PAGINA}&offset=${catalogo.length}`
    )
    catalogo.push(...(pagina as unknown as AlimentoDelCatalogo[]))
    if (pagina.length < PAGINA) break
  }
  if (catalogo.length === 0) throw errorInterno('el catálogo está vacío')
  return catalogo
}

export const interpretarComida = (req: Request, entorno: Entorno): Promise<Response> =>
  atender('interpretar-comida', req, entorno, async ({ sesion, cuerpo, signal }) => {
    const texto = typeof cuerpo.texto === 'string' ? cuerpo.texto.trim() : ''
    if (texto.length < 1 || texto.length > LARGO_DEL_TEXTO) {
      throw new ErrorDeFuncion(
        'TEXTO_INVALIDO',
        400,
        texto ? `Entran hasta ${LARGO_DEL_TEXTO} caracteres.` : 'Escribí qué comiste.'
      )
    }
    const pedido = cuerpo.modelo_id ?? null
    if (pedido !== null && !esUuid(pedido)) {
      throw new ErrorDeFuncion('SIN_MODELO', 400, 'Ese modelo no está en tu lista.')
    }

    const modelo = await prepararModelo(sesion, pedido, entorno.claveMaestra)
    const items = await interpretar(modelo, texto, await leerCatalogo(sesion), signal)
    return { items, modelo: modelo.modelo }
  })
