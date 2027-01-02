import { CardSeccion } from '@/components/card-seccion'
import { porPorcion } from '@/datos/comidas'
import type { Totales } from '@/lib/nutricion'
import { escribirValor } from '@/paginas/comidas/nutrientes'
import { TablaDeNutrientes } from '@/paginas/comidas/TablaDeNutrientes'

export const QUE_ES_PARCIAL =
  '«Parcial» es que a algún alimento le falta ese dato: el total real es ese o más.'

interface Props {
  /** De todos los ingredientes. */
  totales: Totales
  /** `undefined` si todavía no se sabe cuántas porciones salen. */
  rinde: number | undefined
}

/** Lo que aporta una porción y, en una línea, la receta entera. */
export function TotalDeLaReceta({ totales, rinde }: Props) {
  const entera = `La receta entera: ${escribirValor('kcal', totales.kcal.valor)}${totales.kcal.parcial && totales.kcal.valor !== null ? ', parcial' : ''}.`
  const parcial = Object.values(totales).some((t) => t.parcial)
  return (
    <CardSeccion
      titulo="Total por porción"
      descripcion={parcial ? `${entera} ${QUE_ES_PARCIAL}` : entera}
    >
      {rinde === undefined ? (
        <p className="text-m3-body-md">Poné cuántas porciones rinde para ver lo de cada una.</p>
      ) : (
        <TablaDeNutrientes valores={porPorcion(totales, rinde)} />
      )}
    </CardSeccion>
  )
}
