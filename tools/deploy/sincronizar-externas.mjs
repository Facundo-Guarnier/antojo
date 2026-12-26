#!/usr/bin/env node
/**
 * sincronizar-externas.mjs — refresca las COPIAS de las migraciones externas (un esquema con dueño,
 * p. ej. `plataforma` del repo de cuentas) en `supabase/migrations/` de este repo.
 *
 * 🔗 `guarnold-hub/base-proyectos/docs/guides/despliegue-supabase.md` §Esquema compartido con dueño.
 *
 * ## Qué hace
 *
 * Lee `migraciones.externas` ({ patron, dueno, origen? }) de `supabase/despliegue.json`.
 *   - Origen: `externas.origen` (ruta relativa a la raíz del repo) o, por defecto,
 *     `../<dueno>/supabase/migrations` (repo hermano).
 *   - Sin flags: copia del dueño los archivos que matchean `patron` que son nuevos o distintos.
 *     Los locales que matchean y ⊥ están en el dueño («huérfanos») se INFORMAN y ⊥ se borran.
 *   - `--verificar`: ⊥ escribe. Sale 1 si hay algún nuevo, distinto o huérfano.
 *
 * Si el origen ⊥ existe (p. ej. en CI, sin repo hermano) avisa y sale 0: no hay nada que
 * verificar contra el dueño desde ahí.
 *
 * ## Uso
 *
 *   node tools/deploy/sincronizar-externas.mjs              # copia lo que falta o difiere
 *   node tools/deploy/sincronizar-externas.mjs --verificar  # ⊥ escribe; 1 si algo está desalineado
 *
 * ⊥ habla con la red ni con Supabase: solo lee y copia archivos.
 */

import { readFileSync, readdirSync, existsSync, copyFileSync } from 'node:fs'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { validarExternas } from './plan-supabase.mjs'

/**
 * Lee `supabase/despliegue.json` de la raíz. Devuelve el objeto, o null si ⊥ existe el archivo.
 * @param {string} raiz
 */
export function leerDespliegue(raiz) {
  const ruta = join(raiz, 'supabase', 'despliegue.json')
  if (!existsSync(ruta)) return null
  return JSON.parse(readFileSync(ruta, 'utf8'))
}

/**
 * Dónde está el repo dueño: `externas.origen` (relativa a la raíz) o el repo hermano por defecto.
 * @param {string} raiz
 * @param {{dueno:string, origen?:string}} externas
 */
export function resolverOrigen(raiz, externas) {
  if (typeof externas.origen === 'string' && externas.origen !== '') {
    return resolve(raiz, externas.origen)
  }
  return resolve(raiz, '..', externas.dueno, 'supabase', 'migrations')
}

/** Archivos `.sql` de `dir` que matchean el regex (sobre el nombre). Ordenados. ⊥ hay dir → []. */
function archivosQueMatchean(dir, re) {
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .filter((a) => a.endsWith('.sql') && re.test(a))
    .sort()
}

/**
 * Compara byte a byte las externas del dueño contra las locales.
 * @param {string} origenDir  migraciones del dueño
 * @param {string} destinoDir migraciones locales
 * @param {RegExp} re         `migraciones.externas.patron` compilado
 * @returns {{nuevos:string[], distintos:string[], iguales:string[], huerfanos:string[]}}
 */
export function planificarSincronizacion(origenDir, destinoDir, re) {
  const delDueno = archivosQueMatchean(origenDir, re)
  const delDuenoSet = new Set(delDueno)
  const locales = new Set(archivosQueMatchean(destinoDir, re))
  const nuevos = []
  const distintos = []
  const iguales = []
  for (const archivo of delDueno) {
    if (!locales.has(archivo)) {
      nuevos.push(archivo)
      continue
    }
    const a = readFileSync(join(origenDir, archivo))
    const b = readFileSync(join(destinoDir, archivo))
    if (a.equals(b)) iguales.push(archivo)
    else distintos.push(archivo)
  }
  const huerfanos = [...locales].filter((a) => !delDuenoSet.has(a)).sort()
  return { nuevos, distintos, iguales, huerfanos }
}

/**
 * Corre la sincronización sobre un repo. ⊥ lanza por errores de config: los devuelve con código 1.
 * @param {string} raiz  raíz del repo que tiene `supabase/despliegue.json`
 * @param {{verificar?: boolean}} [opciones]
 * @returns {{codigo:number, mensajes:string[]}}
 */
export function correr(raiz, { verificar = false } = {}) {
  let despliegue
  try {
    despliegue = leerDespliegue(raiz)
  } catch (e) {
    return { codigo: 1, mensajes: [`supabase/despliegue.json ⊥ es JSON válido: ${e.message}`] }
  }
  const externas = despliegue?.migraciones?.externas
  if (externas === undefined || externas === null) {
    return {
      codigo: 0,
      mensajes: ['sin migraciones.externas en supabase/despliegue.json: nada que sincronizar'],
    }
  }

  let re
  try {
    re = validarExternas(externas).re
  } catch (e) {
    return { codigo: 1, mensajes: [e.message] }
  }

  const origenDir = resolverOrigen(raiz, externas)
  if (!existsSync(origenDir)) {
    return {
      codigo: 0,
      mensajes: [
        `aviso: ${origenDir} ⊥ está: el repo dueño (${externas.dueno}) ⊥ está al lado de este, ⊥ se puede verificar. ` +
          'En CI no hay repo hermano: se salta.',
      ],
    }
  }

  const destinoDir = join(raiz, 'supabase', 'migrations')
  const plan = planificarSincronizacion(origenDir, destinoDir, re)
  const mensajes = []

  if (verificar) {
    const desalineados = [
      ...plan.nuevos.map((a) => `nuevo (falta copiar): ${a}`),
      ...plan.distintos.map((a) => `distinto del dueño: ${a}`),
      ...plan.huerfanos.map((a) => `huérfano (⊥ está en ${externas.dueno}): ${a}`),
    ]
    if (desalineados.length === 0) {
      mensajes.push(`OK: ${plan.iguales.length} copias externas al día con ${externas.dueno}`)
      return { codigo: 0, mensajes }
    }
    mensajes.push(
      `copias externas desalineadas con ${externas.dueno}:`,
      ...desalineados.map((d) => `  - ${d}`)
    )
    mensajes.push('Refrescar: node tools/deploy/sincronizar-externas.mjs')
    return { codigo: 1, mensajes }
  }

  for (const archivo of [...plan.nuevos, ...plan.distintos]) {
    copyFileSync(join(origenDir, archivo), join(destinoDir, archivo))
    const tipo = plan.nuevos.includes(archivo) ? 'copiado (nuevo)' : 'actualizado (distinto)'
    mensajes.push(`${tipo}: ${archivo}`)
  }
  if (plan.nuevos.length + plan.distintos.length === 0) {
    mensajes.push(`al día: ${plan.iguales.length} copias externas iguales a ${externas.dueno}`)
  }
  for (const archivo of plan.huerfanos) {
    mensajes.push(`huérfano (⊥ está en ${externas.dueno}, NO se borra): ${archivo}`)
  }
  return { codigo: 0, mensajes }
}

// ─── CLI ───────────────────────────────────────────────────────────────────────

const esEntrada = import.meta.url === pathToFileURL(process.argv[1] ?? '').href
if (esEntrada) {
  const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
  const { codigo, mensajes } = correr(raiz, { verificar: process.argv.includes('--verificar') })
  for (const m of mensajes) console.log(m)
  process.exit(codigo)
}
