import { base, errorPropio, ErrorDeDatos, exigir, exigirSinDatos, traerTodo } from '@/datos/cliente'
import { COLUMNAS_DEL_ITEM, esquemaDeCopia, type Cambio, type Copia } from '@/datos/lista/modelo'
import { diaDeHoy } from '@/lib/dia'
import { usuarioActual } from '@/lib/auth'
import { esFalloDeRed } from '@/lib/fallo-de-red'
import { z } from '@/lib/validacion'

/** Con señal muy mala un pedido puede quedar colgado minutos, y detrás de él toda la cola. */
const ESPERA_MAXIMA = 15_000
const limite = () => AbortSignal.timeout(ESPERA_MAXIMA)

export async function traerLista(): Promise<Omit<Copia, 'aOjo'>> {
  const [lista, items] = await Promise.all([
    exigirSinDatos(
      base
        .from('listas')
        .select('desde, hasta, armada_en')
        .abortSignal(limite())
        .retry(false)
        .maybeSingle()
    ),
    traerTodo((d, h) =>
      base
        .from('lista_items')
        .select(COLUMNAS_DEL_ITEM)
        .order('id')
        .range(d, h)
        .abortSignal(limite())
        .retry(false)
    ),
  ])
  const leida = esquemaDeCopia.safeParse({ lista, items, aOjo: null })
  if (!leida.success) throw errorPropio('respuesta_invalida')
  return { lista: leida.data.lista, items: leida.data.items }
}

class OtraCuenta extends Error {
  constructor() {
    super('La sesión no es de la cuenta de la lista.')
    this.name = 'OtraCuenta'
  }
}

/** Los cambios los hizo esa cuenta: con otra, o sin sesión, no se manda ni se trae nada. */
export async function exigirLaCuenta(cuenta: string): Promise<void> {
  const vence = new Promise<never>((_, fallar) => {
    setTimeout(() => fallar(new Error('timeout')), ESPERA_MAXIMA)
  })
  const usuario = await Promise.race([usuarioActual(), vence])
  if (usuario?.id !== cuenta) throw new OtraCuenta()
}

const enItems = () => base.from('lista_items')

/** Un cambio sobre un ítem que ya no está afecta 0 filas: no es un error. */
export async function subirCambio(cuenta: string, cambio: Cambio): Promise<void> {
  const { item } = cambio
  const actualizar = (campos: Parameters<ReturnType<typeof enItems>['update']>[0]) =>
    enItems().update(campos).eq('id', item).abortSignal(limite())
  switch (cambio.tipo) {
    case 'tachar':
      await exigirSinDatos(actualizar({ tachado_en: cambio.en, tachado_gramos: cambio.gramos }))
      return
    case 'destachar':
      await exigirSinDatos(actualizar({ tachado_en: null, tachado_gramos: null }))
      return
    case 'corregir':
      await exigirSinDatos(actualizar({ cantidad: cambio.cantidad }))
      return
    case 'quitar':
      await exigirSinDatos(actualizar({ quitado: true }))
      return
    case 'traer':
      await exigirSinDatos(actualizar({ quitado: false }))
      return
    case 'borrar':
      await exigirSinDatos(enItems().delete().eq('id', item).abortSignal(limite()))
      return
    case 'agregar': {
      const { id, nombre, cantidad, tachado_en, created_at } = cambio.fila
      await exigirSinDatos(
        enItems()
          .upsert(
            // Con el dueño escrito, si la sesión fuera de otra cuenta la base lo rechaza en vez de guardarlo ahí.
            { id, dueno: cuenta, origen: 'mano', nombre, cantidad, tachado_en, created_at },
            { onConflict: 'id', ignoreDuplicates: true }
          )
          .abortSignal(limite())
      )
    }
  }
}

export interface Pedido {
  desde: string
  hasta: string
  /** Empezar de cero: solo queda lo agregado a mano que no se compró. */
  nueva: boolean
}

/** Devuelve cuántas comidas a ojo quedaron afuera. */
export async function armar(pedido: Pedido): Promise<number> {
  const respuesta = await exigir(
    base.rpc('armar_lista', { p: { ...pedido, hoy: diaDeHoy() } }).abortSignal(limite())
  )
  const leida = z.object({ a_ojo: z.number() }).safeParse(respuesta)
  if (!leida.success) throw errorPropio('respuesta_invalida')
  return leida.data.a_ojo
}

/**
 * - `red`: no hubo respuesta.
 * - `sesion`: falta la sesión o el permiso. El cambio puede estar bien: se guarda.
 * - `servidor`: la base anda mal o todavía no se actualizó. También se guarda.
 * - `rechazo`: la base contestó que no, y va a contestar siempre lo mismo.
 */
export type Causa = 'red' | 'sesion' | 'servidor' | 'rechazo'

export function causaDelFallo(error: unknown): Causa {
  if (error instanceof OtraCuenta) return 'sesion'
  // Lo que no es de la base vino de preguntar por la sesión.
  if (!(error instanceof ErrorDeDatos)) return esFalloDeRed(error) ? 'red' : 'servidor'
  const { status, code = '' } = error
  if (error.motivo === 'sin_acceso' || error.motivo === 'sin_consentimiento') return 'sesion'
  if (!status) return 'red'
  if (status === 401 || status === 403 || code === '42501') return 'sesion'
  // PGRST0, 2 y 3: conexión, esquema y pase. No hablan del dato.
  if (status >= 500 || status === 408 || status === 429 || /^PGRST[023]/.test(code)) {
    return 'servidor'
  }
  return 'rechazo'
}
