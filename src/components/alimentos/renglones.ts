import {
  escribirCantidad,
  leerCantidad,
  redondear,
  siguientePaso,
} from '@/components/alimentos/cantidades'
import type { Alimento } from '@/datos/alimentos'
import type { ComidaAGuardar, Ingrediente } from '@/datos/comidas'
import type { ItemARegistrar, ItemRegistrado } from '@/datos/registros'
import { aporte, NUTRIENTES, sumarAportes, type Nutrientes, type Totales } from '@/lib/nutricion'

export type IngredienteAGuardar = ComidaAGuardar['ingredientes'][number]

/** La medida que cuenta de a un gramo. Las demás son porciones caseras. */
export const EN_GRAMOS = 'gramos'

export interface Medida {
  clave: string
  porcion_id: string | null
  nombre: string
  /** Lo que pesa una. */
  gramos: number
}

export interface Renglon {
  clave: string
  alimento: Alimento
  /** Las porciones entre las que se puede elegir. Los gramos están siempre, aparte. */
  porciones: Medida[]
  /** `EN_GRAMOS` o la clave de una de `porciones`. */
  medida: string
  /** La cantidad como se escribió: mientras se edita puede no ser un número. */
  texto: string
}

/** Lo que acepta la base. */
const MAXIMO = { renglones: 100, cantidad: 10_000, gramos: 100_000 }
const PASO = { porcion: 0.5, gramos: 10 }
/** Sin ninguna porción cargada se arranca en 100 g, que es como están los valores del catálogo. */
const GRAMOS_INICIALES = 100

// ── Leer un renglón ──────────────────────────────────────────────────────────

export const porcionDe = (r: Renglon): Medida | null =>
  r.porciones.find((p) => p.clave === r.medida) ?? null

/** `null` si lo escrito no es una cantidad que se pueda guardar. `gramos` es el total. */
export function medir(r: Renglon): { cantidad: number; gramos: number } | null {
  const cantidad = leerCantidad(r.texto)
  if (cantidad === null) return null
  const porcion = porcionDe(r)
  const gramos = redondear(cantidad * (porcion?.gramos ?? 1))
  if (gramos <= 0 || gramos > MAXIMO.gramos) return null
  if (porcion && cantidad > MAXIMO.cantidad) return null
  return { cantidad: porcion ? cantidad : 1, gramos }
}

/** `null` si la cantidad no sirve. Un nutriente en `null` es «sin dato». */
export function aporteDe(r: Renglon): Nutrientes | null {
  const medido = medir(r)
  return medido && aporte(r.alimento, medido.gramos)
}

const SIN_DATOS = Object.fromEntries(NUTRIENTES.map((n) => [n, null])) as Nutrientes

/** Un renglón con la cantidad a medio escribir cuenta como dato que falta: el total queda parcial. */
export const totalesDeRenglones = (renglones: readonly Renglon[]): Totales =>
  sumarAportes(renglones.map((r) => aporteDe(r) ?? SIN_DATOS))

/** La cantidad para leer: «1 plato», «2 × unidad», «150 g». */
export function describirCantidad(r: Renglon): string {
  const porcion = porcionDe(r)
  if (!porcion) return `${r.texto} g`
  return r.texto === '1' ? `1 ${porcion.nombre}` : `${r.texto} × ${porcion.nombre}`
}

// ── Armar renglones ──────────────────────────────────────────────────────────

const medidasDe = (alimento: Alimento): Medida[] =>
  alimento.porciones.map((p) => ({
    clave: p.id,
    porcion_id: p.id,
    nombre: p.nombre,
    gramos: p.gramos,
  }))

/** Uno de la porción predeterminada o, si no hay, de la primera. */
export function renglonNuevo(alimento: Alimento, clave: string): Renglon {
  const porciones = medidasDe(alimento)
  const inicial = alimento.porciones.find((p) => p.predeterminada) ?? alimento.porciones[0]
  return {
    clave,
    alimento,
    porciones,
    medida: inicial?.id ?? EN_GRAMOS,
    texto: inicial ? '1' : String(GRAMOS_INICIALES),
  }
}

/** Con los gramos que se guardaron, aunque después haya cambiado lo que pesa la porción. */
function renglonGuardado(
  alimento: Alimento,
  clave: string,
  guardado: {
    gramos: number
    cantidad: number
    porcion: { id: string | null; nombre: string } | null
  }
): Renglon {
  const { gramos, cantidad, porcion } = guardado
  const porciones = medidasDe(alimento)
  const base = { clave, alimento }
  if (!porcion) {
    return { ...base, porciones, medida: EN_GRAMOS, texto: escribirCantidad(gramos) }
  }
  const texto = escribirCantidad(cantidad)
  const igual = porciones.find(
    (p) =>
      (porcion.id === null ? p.nombre === porcion.nombre : p.porcion_id === porcion.id) &&
      redondear(p.gramos * cantidad) === redondear(gramos)
  )
  if (igual) return { ...base, porciones, medida: igual.clave, texto }
  const guardada: Medida = {
    clave: 'guardada',
    porcion_id: porcion.id,
    nombre: porcion.nombre,
    gramos: gramos / cantidad,
  }
  return { ...base, porciones: [guardada, ...porciones], medida: guardada.clave, texto }
}

const porId = (alimentos: readonly Alimento[]) => new Map(alimentos.map((a) => [a.id, a]))

/** Para editar una comida habitual. `alimentos` es lo de `useAlimentos`: de ahí salen las otras porciones. */
export function renglonesDeIngredientes(
  ingredientes: readonly Ingrediente[],
  alimentos: readonly Alimento[]
): Renglon[] {
  const catalogo = porId(alimentos)
  return ingredientes.map((i) =>
    renglonGuardado(catalogo.get(i.alimento_id) ?? { ...i.alimento, porciones: [] }, i.id, {
      gramos: i.gramos,
      cantidad: i.cantidad,
      porcion: i.porcion && { id: i.porcion_id, nombre: i.porcion.nombre },
    })
  )
}

/**
 * Para corregir un registro. `sinAlimento` son los que ya no están en el catálogo (borrados o archivados): no se pueden
 * volver a guardar, y la pantalla tiene que decirlo antes de reemplazar el registro.
 */
export function renglonesDeItems(
  items: readonly ItemRegistrado[],
  alimentos: readonly Alimento[]
): { renglones: Renglon[]; sinAlimento: ItemRegistrado[] } {
  const catalogo = porId(alimentos)
  const renglones: Renglon[] = []
  const sinAlimento: ItemRegistrado[] = []
  for (const i of items) {
    const alimento = i.alimento_id === null ? undefined : catalogo.get(i.alimento_id)
    if (!alimento || i.gramos === null) {
      sinAlimento.push(i)
      continue
    }
    const porcion = i.porcion_nombre === null ? null : { id: null, nombre: i.porcion_nombre }
    renglones.push(
      renglonGuardado(alimento, i.id, { gramos: i.gramos, cantidad: i.cantidad, porcion })
    )
  }
  return { renglones, sinAlimento }
}

// ── Cambiar un renglón ───────────────────────────────────────────────────────

/** Un paso más o menos: media porción o 10 g. `null` si no se puede. */
export function conUnPaso(r: Renglon, sentido: 1 | -1): Renglon | null {
  const paso = porcionDe(r) ? PASO.porcion : PASO.gramos
  const siguiente = siguientePaso(leerCantidad(r.texto) ?? 0, paso, sentido)
  if (siguiente === null) return null
  const cambiado = { ...r, texto: escribirCantidad(siguiente) }
  return medir(cambiado) ? cambiado : null
}

/** A gramos conserva lo que pesaba. De gramos a una porción, la media porción más cercana. */
export function conOtraMedida(r: Renglon, medida: string): Renglon {
  if (medida === r.medida) return r
  const cambiado = { ...r, medida }
  const porcion = porcionDe(cambiado)
  const medido = medir(r)
  if (!porcion) return { ...cambiado, texto: escribirCantidad(medido?.gramos ?? GRAMOS_INICIALES) }
  if (!medido) return { ...cambiado, texto: '1' }
  if (r.medida !== EN_GRAMOS) return cambiado
  const medias = Math.max(1, Math.round(medido.gramos / porcion.gramos / PASO.porcion))
  return { ...cambiado, texto: escribirCantidad(medias * PASO.porcion) }
}

// ── La lista ─────────────────────────────────────────────────────────────────

export interface EstadoDeLaLista {
  renglones: Renglon[]
  /** Lo último que pasó, para mostrarlo y que lo diga el lector de pantalla. */
  aviso: string
}

export type Accion =
  | { tipo: 'agregar'; alimento: Alimento; clave: string }
  | { tipo: 'escribir'; clave: string; texto: string }
  | { tipo: 'paso'; clave: string; sentido: 1 | -1 }
  | { tipo: 'medida'; clave: string; medida: string }
  | { tipo: 'quitar'; clave: string }
  | { tipo: 'reemplazar'; renglones: Renglon[] }

/** Otra vez el mismo alimento: suma una porción, o el peso de una si está en gramos. */
function conUnoMas(r: Renglon, nuevo: Renglon): Renglon {
  const actual = medir(r)
  if (!actual) return { ...nuevo, clave: r.clave }
  const suma = porcionDe(r) ? actual.cantidad + 1 : actual.gramos + (medir(nuevo)?.gramos ?? 0)
  const sumado = { ...r, texto: escribirCantidad(suma) }
  return medir(sumado) ? sumado : r
}

export function reducirLista(estado: EstadoDeLaLista, accion: Accion): EstadoDeLaLista {
  const { renglones } = estado
  const cambiar = (clave: string, cambio: (r: Renglon) => Renglon): EstadoDeLaLista => ({
    renglones: renglones.map((r) => (r.clave === clave ? cambio(r) : r)),
    aviso: '',
  })
  switch (accion.tipo) {
    case 'agregar': {
      const { nombre } = accion.alimento
      const nuevo = renglonNuevo(accion.alimento, accion.clave)
      const repetido = renglones.find((r) => r.alimento.id === accion.alimento.id)
      if (repetido) {
        const sumado = conUnoMas(repetido, nuevo)
        return {
          ...cambiar(repetido.clave, () => sumado),
          aviso: `${nombre} ya estaba: ahora ${describirCantidad(sumado)}.`,
        }
      }
      if (renglones.length >= MAXIMO.renglones) {
        return { renglones, aviso: `Entran hasta ${MAXIMO.renglones} alimentos.` }
      }
      return {
        renglones: [...renglones, nuevo],
        aviso: `Agregaste ${nombre}: ${describirCantidad(nuevo)}.`,
      }
    }
    case 'escribir':
      return cambiar(accion.clave, (r) => ({ ...r, texto: accion.texto }))
    case 'paso':
      return cambiar(accion.clave, (r) => conUnPaso(r, accion.sentido) ?? r)
    case 'medida':
      return cambiar(accion.clave, (r) => conOtraMedida(r, accion.medida))
    case 'quitar': {
      const quitado = renglones.find((r) => r.clave === accion.clave)
      return {
        renglones: renglones.filter((r) => r !== quitado),
        aviso: quitado ? `Quitaste ${quitado.alimento.nombre}.` : '',
      }
    }
    case 'reemplazar':
      return { renglones: accion.renglones, aviso: '' }
  }
}

// ── Lo que se guarda ─────────────────────────────────────────────────────────

/** `null` si no hay nada o si alguna cantidad no sirve. */
function mapearMedidos<T>(
  renglones: readonly Renglon[],
  armar: (r: Renglon, medido: { cantidad: number; gramos: number }) => T
): T[] | null {
  const armados: T[] = []
  for (const r of renglones) {
    const medido = medir(r)
    if (!medido) return null
    armados.push(armar(r, medido))
  }
  return armados.length > 0 ? armados : null
}

export const itemsDe = (renglones: readonly Renglon[]) =>
  mapearMedidos(renglones, (r, medido): ItemARegistrar => ({
    alimento_id: r.alimento.id,
    ...medido,
    porcion_nombre: porcionDe(r)?.nombre ?? null,
  }))

export const ingredientesDe = (renglones: readonly Renglon[]) =>
  mapearMedidos(renglones, (r, medido): IngredienteAGuardar => ({
    alimento_id: r.alimento.id,
    ...medido,
    porcion_id: porcionDe(r)?.porcion_id ?? null,
  }))
