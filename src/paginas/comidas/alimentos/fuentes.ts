import { esPropio, type Alimento, type OrigenDelAlimento } from '@/datos/alimentos'

export const URL_DE_FOODDATA = 'https://fdc.nal.usda.gov/'

/** De dónde salieron los valores, para leer. */
export const FUENTE: Record<OrigenDelAlimento, string> = {
  usda_sr: 'USDA FoodData Central (SR Legacy)',
  usda_fndds: 'USDA FoodData Central (FNDDS)',
  etiqueta: 'La etiqueta del paquete',
  manual: 'Cargado a mano',
}

export const esDeUsda = ({ origen }: Pick<Alimento, 'origen'>) =>
  origen === 'usda_sr' || origen === 'usda_fndds'

/** «cargado por vos» o «sin revisar». Uno propio no lo revisa nadie más. */
export function marcaDelAlimento(alimento: Alimento): string | null {
  if (esPropio(alimento)) return 'cargado por vos'
  return alimento.revision === 'sin_revisar' ? 'sin revisar' : null
}
