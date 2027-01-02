import { estadoDe, totalesDelPlan, type Planeada } from '@/datos/plan'
import { esReceta, type Comida } from '@/datos/comidas'
import { diaLogico } from '@/lib/dia'
import { escribirPorciones } from '@/paginas/cocina/porciones'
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
export function describirPlaneada({ comida, tanda, tamano }: Planeada): string {
  if (tanda) return tanda.items.map((i) => i.nombre).join(' · ')
  return comida ? describirComida(comida) : describirAOjo(tamano)
}

/** «2 porciones», «ya cocinada»: lo que distingue a una receta o una sobra. Sin nada que decir, vacío. */
export const detallesDeCocina = ({ porciones, tanda }: Planeada): string[] => [
  ...(porciones === 1 ? [] : [escribirPorciones(porciones)]),
  ...(tanda ? ['ya cocinada'] : []),
]

/** La receta, si todavía no se cocinó. */
export const recetaPorCocinar = ({ comida, tanda }: Planeada): Comida | null =>
  comida && esReceta(comida) && !tanda ? comida : null

/** Es de una receta o de una sobra: se cuenta en porciones. */
export const tienePorciones = ({ comida, tanda }: Planeada): boolean =>
  tanda !== null || (comida !== null && esReceta(comida))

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
