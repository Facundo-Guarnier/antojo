import type { AjusteDeTanda, Tanda } from '@/datos/tandas'
import { escribirPorciones, leerPorciones, leerPorcionesDe } from '@/paginas/cocina/porciones'
import type { Leido } from '@/paginas/hoy/formularios'

export type Motivo = 'otra-persona' | 'tirada' | 'salieron'

/** Lo que entra en una tanda. */
const MAXIMO = 500

const redondear = (n: number) => Math.round(n * 10_000) / 10_000

/** Los totales nuevos de la tanda y cuántas porciones van a quedar, o por qué no se puede. */
export function calcularAjuste(
  tanda: Tanda,
  motivo: Motivo,
  texto: string
): Leido<{ cambios: Omit<AjusteDeTanda, 'id' | 'previa'>; quedan: number }> {
  const { porciones, descartadas, quedan } = tanda
  if (motivo !== 'salieron') {
    const leidas = leerPorcionesDe(tanda, texto)
    if (leidas.error !== undefined) return leidas
    return {
      valor: {
        cambios: { descartadas: redondear(descartadas + leidas.valor) },
        quedan: redondear(quedan - leidas.valor),
      },
    }
  }
  const leidas = leerPorciones(texto, MAXIMO)
  if (leidas.error !== undefined) return leidas
  const usadas = redondear(porciones - quedan)
  if (leidas.valor < usadas) {
    return { error: `No puede ser menos que lo que ya salió de ahí: ${escribirPorciones(usadas)}.` }
  }
  return {
    valor: { cambios: { porciones: leidas.valor }, quedan: redondear(leidas.valor - usadas) },
  }
}
