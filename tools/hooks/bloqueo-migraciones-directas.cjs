#!/usr/bin/env node
/**
 * Hook PreToolUse (matcher Write|Edit): el flujo de migraciones es
 * `supabase/migrations-draft/<desc>.sql` -> prueba local (`supa`) -> `tools/deploy/promover-migracion.mjs`.
 * Escribir directo en `supabase/migrations/` saltea el revisor y la numeracion.
 *
 * Reglas:
 * - Crear un archivo nuevo en `supabase/migrations/` -> BLOQUEADO.
 * - Editar uno existente -> permitido SOLO si cambia la cabecera de comentarios
 *   (lineas que empiezan con `--` o vacias). El cuerpo SQL no se toca: ya fue aplicado.
 */
'use strict'

const fs = require('node:fs')
const { leerEntrada } = require('./entrada-hook.cjs')

const RE_MIGRACION = /(^|\/)supabase\/migrations\/[^/]+$/

/** Ruta normalizada con barras "/" (Windows entrega "\"). */
function normalizar(ruta) {
  return String(ruta || '').replace(/\\/g, '/')
}

/** Cuerpo SQL: sin comentarios de linea `--` ni lineas vacias. */
function cuerpo(texto) {
  return texto
    .split(/\r?\n/)
    .filter((l) => {
      const t = l.trim()
      return t !== '' && !t.startsWith('--')
    })
    .join('\n')
}

/** Aplica un Edit como lo hace la herramienta: primera ocurrencia, o todas con replace_all. */
function aplicarEdit(actual, viejo, nuevo, todas) {
  if (!actual.includes(viejo)) return null
  if (todas) return actual.split(viejo).join(nuevo)
  return actual.replace(viejo, () => nuevo)
}

/**
 * Decide sobre una escritura. Devuelve { bloquear, motivo } o null si no aplica.
 * `leer` es inyectable para tests.
 */
function decidir(entrada, leer = (p) => fs.readFileSync(p, 'utf8')) {
  const ruta = normalizar(entrada.tool_input && entrada.tool_input.file_path)
  if (!RE_MIGRACION.test(ruta)) return null

  let actual = null
  try {
    actual = leer(entrada.tool_input.file_path)
  } catch {
    actual = null
  }

  if (actual === null) {
    return {
      bloquear: true,
      motivo:
        'crear una migracion nueva directo en supabase/migrations/. Escribila en ' +
        'supabase/migrations-draft/<desc>.sql (sin timestamp), probala con supa y promovela con tools/deploy/promover-migracion.mjs.',
    }
  }

  let proximo
  if (entrada.tool_name === 'Edit') {
    const ti = entrada.tool_input
    proximo = aplicarEdit(actual, ti.old_string || '', ti.new_string || '', !!ti.replace_all)
    if (proximo === null) return null // el Edit va a fallar solo; no es asunto nuestro
  } else {
    proximo = String(entrada.tool_input.content || '')
  }

  if (cuerpo(actual) === cuerpo(proximo)) return null // solo cabecera de comentarios
  return {
    bloquear: true,
    motivo:
      'modificar el cuerpo SQL de una migracion ya aplicada (Control 10: inmutables). ' +
      'El cambio va en un borrador nuevo en supabase/migrations-draft/. Solo se permite tocar la cabecera de comentarios.',
  }
}

function main() {
  const entrada = leerEntrada()
  if (!entrada || !['Write', 'Edit'].includes(entrada.tool_name)) process.exit(0)
  const res = decidir(entrada)
  if (!res || !res.bloquear) process.exit(0)
  process.stderr.write(`Bloqueado por tools/hooks/bloqueo-migraciones-directas.cjs: intentaste ${res.motivo}\n`)
  process.exit(2)
}

if (require.main === module) main()
module.exports = { decidir, cuerpo, aplicarEdit, normalizar }
