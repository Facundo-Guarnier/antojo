import { z } from '@/lib/validacion'
import { escribirCantidad, redondear } from '@/components/alimentos/cantidades'
import {
  normalizar,
  type Alimento,
  type AlimentoAGuardar,
  type EstadoDelAlimento,
} from '@/datos/alimentos'
import { nuevoId } from '@/datos/escritura'
import { NUTRIENTES, type Nutriente, type Nutrientes } from '@/lib/nutricion'
import {
  erroresPorCampo,
  gramosDeUnaPorcion,
  leerNumero,
  nombreObligatorio,
  numeroOpcional,
} from '@/paginas/comidas/formulario/numeros'
import { escribirValor, PRESENTACION } from '@/paginas/comidas/nutrientes'

export interface PorcionEnBorrador {
  id: string
  nombre: string
  gramos: string
}

/** El formulario tal como se escribió: los números son texto hasta guardar. */
export interface BorradorDeAlimento {
  nombre: string
  estado: EstadoDelAlimento
  origen: 'etiqueta' | 'manual'
  /** Para qué cantidad son los valores escritos. Se guardan siempre por 100 g. */
  base: '100g' | 'porcion'
  gramosDeLaBase: string
  valores: Record<Nutriente, string>
  porciones: PorcionEnBorrador[]
  /** El `id` de la que se usa al agregar el alimento. */
  predeterminada: string | null
}

const porNutriente = <T>(armar: (n: Nutriente) => T) =>
  Object.fromEntries(NUTRIENTES.map((n) => [n, armar(n)])) as Record<Nutriente, T>

export function borradorNuevo(nombre = ''): BorradorDeAlimento {
  return {
    nombre,
    estado: 'listo',
    origen: 'etiqueta',
    base: '100g',
    gramosDeLaBase: '',
    valores: porNutriente(() => ''),
    porciones: [],
    predeterminada: null,
  }
}

export function borradorDesde(alimento: Alimento): BorradorDeAlimento {
  return {
    nombre: alimento.nombre,
    estado: alimento.estado,
    origen: alimento.origen === 'etiqueta' ? 'etiqueta' : 'manual',
    base: '100g',
    gramosDeLaBase: '',
    valores: porNutriente((n) => {
      const valor = alimento[n]
      return valor === null ? '' : escribirCantidad(valor)
    }),
    porciones: alimento.porciones.map((p) => ({
      id: p.id,
      nombre: p.nombre,
      gramos: escribirCantidad(p.gramos),
    })),
    predeterminada:
      (alimento.porciones.find((p) => p.predeterminada) ?? alimento.porciones[0])?.id ?? null,
  }
}

/** La primera arranca con los gramos de la etiqueta, si los valores son por porción. */
export function porcionNueva(borrador: BorradorDeAlimento): PorcionEnBorrador {
  const esLaDeLaEtiqueta = borrador.base === 'porcion' && borrador.porciones.length === 0
  return {
    id: nuevoId(),
    nombre: esLaDeLaEtiqueta ? 'porción' : '',
    gramos: esLaDeLaEtiqueta ? borrador.gramosDeLaBase : '',
  }
}

/** Por cuánto se multiplica lo escrito para llevarlo a 100 g. `null` si falta saber cuánto pesa la porción. */
function factorDe({ base, gramosDeLaBase }: BorradorDeAlimento): number | null {
  if (base === '100g') return 1
  const gramos = leerNumero(gramosDeLaBase)
  return gramos ? 100 / gramos : null
}

/** Lo que da un valor cada 100 g, para mostrarlo al lado. `null` si no hay nada que convertir. */
export function convertidoA100g(borrador: BorradorDeAlimento, n: Nutriente): number | null {
  const factor = factorDe(borrador)
  const valor = leerNumero(borrador.valores[n])
  if (borrador.base === '100g' || factor === null || valor === null) return null
  return redondear(valor * factor)
}

/** Los topes de la base: nada tiene más de 100 g de grasa cada 100 g. */
const MAXIMO_CADA_100G = { kcal: 1000, g: 100, mg: 100_000 }

function esquema(borrador: BorradorDeAlimento) {
  const factor = factorDe(borrador)
  const nombres = borrador.porciones.map((p) => normalizar(p.nombre))
  return z.object({
    nombre: nombreObligatorio(120),
    estado: z.enum(['crudo', 'cocido', 'listo']),
    origen: z.enum(['etiqueta', 'manual']),
    gramosDeLaBase: borrador.base === 'porcion' ? gramosDeUnaPorcion : z.string(),
    valores: z.object(
      porNutriente((n) =>
        numeroOpcional((valor) => {
          const cada100 = redondear(valor * (factor ?? 1))
          const maximo = MAXIMO_CADA_100G[PRESENTACION[n].unidad]
          return factor !== null && cada100 > maximo
            ? `Da ${escribirValor(n, cada100)} cada 100 g y el máximo es ${escribirValor(n, maximo)}. Revisá el valor y para qué cantidad es.`
            : null
        })
      )
    ),
    porciones: z.array(
      z.object({
        id: z.string(),
        nombre: nombreObligatorio(60).refine(
          (nombre) => nombres.filter((otro) => otro === normalizar(nombre)).length < 2,
          'Ya hay una porción con ese nombre.'
        ),
        gramos: gramosDeUnaPorcion,
      })
    ),
  })
}

export function validarAlimento(
  borrador: BorradorDeAlimento,
  fijo: { id: string; sinonimos: string[] }
): { alimento: AlimentoAGuardar | null; errores: Record<string, string> } {
  const { data, error } = esquema(borrador).safeParse(borrador)
  if (!data) return { alimento: null, errores: erroresPorCampo(error) }
  const factor = factorDe(borrador) ?? 1
  const nutrientes: Nutrientes = porNutriente((n) => {
    const valor = data.valores[n]
    return valor === null ? null : redondear(valor * factor)
  })
  const elegida = data.porciones.some((p) => p.id === borrador.predeterminada)
    ? borrador.predeterminada
    : data.porciones[0]?.id
  return {
    alimento: {
      ...fijo,
      ...nutrientes,
      nombre: data.nombre,
      estado: data.estado,
      origen: data.origen,
      porciones: data.porciones.map((p) => ({ ...p, predeterminada: p.id === elegida })),
    },
    errores: {},
  }
}

/** Lo que se acaba de guardar, como lo va a devolver la base: para agregarlo a una lista sin esperar. */
export function alimentoGuardado(guardado: AlimentoAGuardar, dueno: string): Alimento {
  return {
    ...guardado,
    dueno,
    archivado_en: null,
    revision: 'sin_revisar',
    porciones: guardado.porciones.map((p, orden) => ({ ...p, orden })),
  }
}
