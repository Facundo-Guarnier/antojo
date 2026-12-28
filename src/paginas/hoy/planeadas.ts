import { estadoDe, totalesDelPlan, type Planeada } from '@/datos/plan'
import { diaLogico } from '@/lib/dia'
import { resolverCuando } from '@/paginas/hoy/cuando'
import {
  describirAOjo,
  describirComida,
  escribirTotalDeKcal,
} from '@/paginas/hoy/describirRegistro'

/** Ni comida ni salteada. Un día pasado sin respuesta también falta. */
export function faltaResolver(planeada: Planeada, hoy: string): boolean {
  const estado = estadoDe(planeada, hoy)
  return estado === 'planeada' || estado === 'sin-registrar'
}

/** Qué lleva, en una línea. */
export const describirPlaneada = ({ comida, tamano }: Planeada): string =>
  comida ? describirComida(comida) : describirAOjo(tamano)

export const kcalDeLaPlaneada = (planeada: Planeada): string =>
  escribirTotalDeKcal(totalesDelPlan([planeada]).kcal)

/** A qué hora queda si se confirma en `en`: la de ese momento, y nunca una que no llegó. */
export function horaDeConfirmar(
  { dia, momento }: Pick<Planeada, 'dia' | 'momento'>,
  en: Date,
  zona: string
): string {
  const esHoy = diaLogico(en, zona) === dia
  const { comido_en } = resolverCuando({
    dia,
    zona,
    esHoy,
    referencia: en,
    ahora: en,
    momento,
    hora: null,
  })
  return comido_en ?? en.toISOString()
}
