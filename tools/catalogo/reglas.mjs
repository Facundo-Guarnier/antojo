/** Reglas fijas del catálogo. Los topes de la base copian los CHECK de `antojo.alimentos` y `antojo.porciones`. */
export const DESVIO_ATWATER_MAXIMO = 0.15
export const SUMA_MACROS_MAXIMA = 101
export const PORCION = { minimo: 1, maximo: 1000 }
const ESTADOS = ['crudo', 'cocido', 'listo']
const REVISIONES = ['revisado', 'sin_revisar']
const SINONIMOS = { cantidad: 30, letras: 2000 }
const TOPES = {
  kcal: 1000,
  proteinas_g: 100,
  carbohidratos_g: 100,
  grasas_g: 100,
  fibra_g: 100,
  sodio_mg: 100000,
  calcio_mg: 100000,
  hierro_mg: 100000,
}

const CAMPOS_DE_ETIQUETA = Object.keys(TOPES)

/** Fecha y dirección de lectura, porción declarada y los ocho nutrientes: el que falta va escrito como `null`. */
export function exigirEtiqueta({ nombre, codigo, etiqueta: e }) {
  const errores = []
  const cantidadValida = (c) => c?.cantidad > 0 && ['g', 'ml'].includes(c.unidad)
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(codigo ?? '')) errores.push('el código no es válido')
  if (!URL.canParse(e?.url ?? '') || !/^https?:/.test(e.url)) errores.push('falta la dirección')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(e?.leida ?? '')) errores.push('falta la fecha de lectura')
  if (!cantidadValida(e?.porcion)) errores.push('falta la porción declarada')
  if (!cantidadValida(e?.valores_por)) errores.push('falta a qué cantidad corresponden los valores')
  for (const c of CAMPOS_DE_ETIQUETA) {
    const valor = e?.valores?.[c]
    if (valor !== null && !(typeof valor === 'number' && valor >= 0)) errores.push(`${c} = ${valor}`)
    if (typeof valor === 'number' && e.sin_cantidad_significativa?.includes(c)) {
      errores.push(`${c} tiene un valor y figura sin cantidad significativa`)
    }
  }
  for (const c of [...Object.keys(e?.valores ?? {}), ...(e?.sin_cantidad_significativa ?? [])]) {
    if (!CAMPOS_DE_ETIQUETA.includes(c)) errores.push(`"${c}" no es un nutriente`)
  }
  if (errores.length) throw new Error(`${nombre}: etiqueta incompleta: ${errores.join('; ')}`)
}

export const normalizar = (s) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()

const largoValido = (s, maximo) =>
  typeof s === 'string' && s.trim().length >= 1 && s.trim().length <= maximo

const repetidos = (xs) => [...new Set(xs.filter((x, i) => xs.indexOf(x) !== i))]

/** Alimentos cuya energía declarada se aparta de 4/4/9 (y 7 del alcohol). */
export function revisarAtwater(catalogo) {
  return catalogo.flatMap(({ nombre, nutrientes: n, alcohol_g }) => {
    if ([n.kcal, n.proteinas_g, n.carbohidratos_g, n.grasas_g].includes(null)) return []
    const calculadas =
      4 * n.proteinas_g + 4 * n.carbohidratos_g + 9 * n.grasas_g + 7 * (alcohol_g ?? 0)
    if (n.kcal === 0 && calculadas === 0) return []
    const desvio = Math.abs(calculadas - n.kcal) / (n.kcal || calculadas)
    return desvio > DESVIO_ATWATER_MAXIMO
      ? [{ nombre, kcal: n.kcal, calculadas: Number(calculadas.toFixed(2)), desvio }]
      : []
  })
}

/** Lo que nunca entra, ni marcado: la base lo rechaza o confunde al buscar. */
export function erroresDeForma(catalogo) {
  const errores = []
  const nombres = catalogo.map((a) => normalizar(a.nombre))
  for (const n of repetidos(nombres)) errores.push(`${n}: nombre repetido`)
  for (const c of repetidos(catalogo.map((a) => `${a.origen}:${a.origen_codigo}`))) {
    errores.push(`${c}: código repetido`)
  }

  for (const a of catalogo) {
    const error = (texto) => errores.push(`${a.nombre}: ${texto}`)
    if (!largoValido(a.nombre, 120)) error('el nombre no tiene entre 1 y 120 letras')
    if (!ESTADOS.includes(a.estado)) error(`estado "${a.estado}"`)
    if (a.origen_codigo.length > 60) error('código de más de 60 letras')

    if (a.sinonimos.length > SINONIMOS.cantidad) error('más de 30 sinónimos')
    if (a.sinonimos.join('').length > SINONIMOS.letras) error('más de 2000 letras de sinónimos')
    for (const s of a.sinonimos) {
      if (!s.trim()) error('sinónimo vacío')
      const propio = normalizar(a.nombre)
      if (normalizar(s) !== propio && nombres.includes(normalizar(s))) {
        error(`el sinónimo "${s}" es el nombre de otro alimento`)
      }
    }

    for (const [columna, tope] of Object.entries(TOPES)) {
      const n = a.nutrientes[columna]
      if (n === null) continue
      if (typeof n !== 'number' || !(n >= 0 && n <= tope)) error(`${columna} = ${n}`)
    }

    if (a.porciones.filter((p) => p.predeterminada).length !== 1) {
      error('tiene que haber una sola porción predeterminada')
    }
    for (const p of repetidos(a.porciones.map((p) => normalizar(p.nombre)))) {
      error(`porción repetida "${p}"`)
    }
    for (const p of a.porciones) {
      if (!largoValido(p.nombre, 60)) error('una porción no tiene entre 1 y 60 letras')
      if (!(p.gramos >= PORCION.minimo && p.gramos <= PORCION.maximo)) {
        error(`la porción "${p.nombre}" pesa ${p.gramos} g`)
      }
    }

    if (!REVISIONES.includes(a.revision)) error(`revisión "${a.revision}"`)
    if (a.revision === 'sin_revisar' && !a.duda?.trim()) error('sin revisar y sin duda escrita')
    if (a.revision === 'revisado' && a.duda) error('revisado y con duda')
  }
  return errores
}

/** Lo que solo entra como «sin revisar», salvo excepción de Atwater con motivo. */
export function avisosDeValores(catalogo) {
  const fueraDeAtwater = new Set(revisarAtwater(catalogo).map((a) => a.nombre))
  return catalogo.flatMap((a) => {
    const { proteinas_g: p, carbohidratos_g: c, grasas_g: g, kcal } = a.nutrientes
    const avisos = []
    if ([kcal, p, c, g].includes(null)) avisos.push('falta la energía o un macronutriente')
    if ((p ?? 0) + (c ?? 0) + (g ?? 0) > SUMA_MACROS_MAXIMA) avisos.push('los macros pasan de 100 g')
    if (fueraDeAtwater.has(a.nombre) && !a.excepcion_atwater?.trim()) avisos.push('fuera de Atwater')
    return avisos.map((aviso) => ({ nombre: a.nombre, revision: a.revision, aviso }))
  })
}

export function exigirReglas(catalogo) {
  const fuera = new Set(revisarAtwater(catalogo).map((a) => a.nombre))
  const errores = [
    ...erroresDeForma(catalogo),
    ...avisosDeValores(catalogo)
      .filter((a) => a.revision === 'revisado')
      .map((a) => `${a.nombre}: figura como revisado, pero ${a.aviso}`),
    ...catalogo
      .filter((a) => a.excepcion_atwater && !fuera.has(a.nombre))
      .map((a) => `${a.nombre}: tiene una excepción de Atwater que no necesita`),
  ]
  if (errores.length) throw new Error(`El catálogo no cumple las reglas:\n${errores.join('\n')}`)
}

/** Los del CHECK de `antojo.alimentos.rubro`. */
export const RUBROS = [
  'verduleria', 'carniceria', 'fiambreria', 'lacteos', 'panaderia', 'almacen', 'congelados', 'bebidas', 'otros', 'no_se_compra',
]
export const DESVIO_PROTEINA_MAXIMO = 0.25
const FUENTES_DE_COMPRA = ['proteina', 'rendimiento', 'rendimiento_vegetal', 'descarte', 'peso', 'etiqueta', 'nombre']
// Lo cocido cambia de peso según lo que es: la carne pierde agua, los granos la absorben.
const RANGOS_DE_COCIDO = {
  almacen: [0.1, 0.65],
  carniceria: [1, 3.5],
  fiambreria: [1, 3.5],
  congelados: [1, 2],
  lacteos: [0.7, 1.3],
  // Hervida no gana peso; algo menos de 1 solo si el crudo ya suma un pelado que acá no va.
  verduleria: [0.9, 3],
}
const RANGO_DE_DESCARTE = [1, 2.5]
const RANGO_DEL_RESTO = [0.1, 2]
// Gramos de polvo por gramo de bebida ya preparada. El mínimo es el del CHECK de `compra_factor`.
const RANGO_DE_POLVO = [0.01, 0.1]

/**
 * Gramos crudos a comprar por gramo de `alimento` según la proteína, que no se va con el agua ni con la grasa.
 * `null` si no hay con qué compararlo.
 */
export function relacionDeProteina(alimento, compra, porNombre) {
  const propia = alimento.nutrientes.proteinas_g
  const cruda = compra.de
    ? porNombre.get(compra.de)?.nutrientes.proteinas_g
    : compra.crudo_usda?.proteinas_g
  if (!(propia > 0 && cruda > 0)) return null
  // Contra un alimento del catálogo, el descarte lo suma su propio factor.
  return propia / cruda / (1 - (compra.de ? 0 : compra.crudo_usda.descarte_pct) / 100)
}

function erroresDeCompra(alimento, { rubro, compra }, porNombre, compras) {
  const errores = []
  if (!RUBROS.includes(rubro)) errores.push(rubro ? `rubro "${rubro}"` : 'falta el rubro')
  if (!compra) return errores

  const { de, nombre, factor, fuente } = compra
  if (rubro === 'no_se_compra') errores.push('no se compra y dice cómo se compra')
  if (Boolean(de) === Boolean(nombre)) errores.push('lleva "de" o "nombre", uno solo')
  if (nombre && !largoValido(nombre, 120)) errores.push('el nombre de compra no tiene entre 1 y 120 letras')
  if (!FUENTES_DE_COMPRA.includes(fuente)) errores.push(`fuente "${fuente}"`)
  if (fuente !== 'nombre' && !compra.detalle?.trim()) errores.push('falta de dónde sale el factor')
  if (de) {
    const destino = compras.get(de)
    if (!porNombre.has(de) || !destino) errores.push(`"${de}" no está en el catálogo`)
    else if (de === alimento.nombre) errores.push('se compra como sí mismo')
    else if (destino.compra?.de) errores.push(`cadena: "${de}" también sale de otro alimento`)
    else if (destino.rubro !== rubro) errores.push(`el rubro no es el de "${de}"`)
  }

  const [minimo, maximo] =
    fuente === 'nombre'
      ? [1, 1]
      : fuente === 'descarte'
        ? RANGO_DE_DESCARTE
        : fuente === 'etiqueta'
          ? RANGO_DE_POLVO
          : alimento.estado === 'cocido'
          ? (RANGOS_DE_COCIDO[rubro] ?? [1, 1])
          : RANGO_DEL_RESTO
  if (!(factor >= minimo && factor <= maximo)) {
    errores.push(`factor ${factor} fuera de ${minimo} a ${maximo}`)
  }
  if (fuente === 'descarte' && !(Math.abs(factor - 1 / (1 - compra.descarte_pct / 100)) <= 0.006)) {
    errores.push(`el factor no sale del descarte de ${compra.descarte_pct} %`)
  }

  if (fuente === 'etiqueta' && !(Math.abs(factor - compra.polvo_g / compra.preparado_g) <= 0.0005)) {
    errores.push(`el factor no sale de ${compra.polvo_g} g de polvo en ${compra.preparado_g} g preparados`)
  }

  if (fuente === 'rendimiento_vegetal') {
    const descarte = de ? 0 : (compra.crudo_usda?.descarte_pct ?? 0)
    const esperado = 1 / (compra.rinde_pct / 100) / (1 - descarte / 100)
    if (!(Math.abs(factor - esperado) <= 0.006)) errores.push(`el factor no sale de que rinde ${compra.rinde_pct} %`)
  }

  const relacion = relacionDeProteina(alimento, compra, porNombre)
  if (alimento.estado === 'cocido' && relacion === null) {
    errores.push('cocido con factor y sin el crudo con qué compararlo')
  }
  if (relacion !== null && Math.abs(factor / relacion - 1) > DESVIO_PROTEINA_MAXIMO && !compra.motivo?.trim()) {
    errores.push(`se aparta de la relación de proteína (${relacion.toFixed(2)}) sin motivo`)
  }
  return errores
}

/** `compras.json` contra el catálogo: ni faltantes, ni sobrantes, ni cadenas, ni factores fuera de lugar. */
export function erroresDeCompras(catalogo, entradas) {
  const porNombre = new Map(catalogo.map((a) => [a.nombre, a]))
  const compras = new Map(entradas.map((e) => [e.nombre, e]))
  return [
    ...repetidos(entradas.map((e) => e.nombre)).map((n) => `${n}: repetido en las compras`),
    ...entradas.filter((e) => !porNombre.has(e.nombre)).map((e) => `${e.nombre}: no está en el catálogo`),
    ...catalogo.flatMap((a) => {
      const entrada = compras.get(a.nombre)
      if (!entrada) return [`${a.nombre}: sin rubro`]
      return erroresDeCompra(a, entrada, porNombre, compras).map((e) => `${a.nombre}: ${e}`)
    }),
  ]
}

export function exigirCompras(catalogo, entradas) {
  const errores = erroresDeCompras(catalogo, entradas)
  if (errores.length) throw new Error(`Las compras no cumplen las reglas:\n${errores.join('\n')}`)
}
