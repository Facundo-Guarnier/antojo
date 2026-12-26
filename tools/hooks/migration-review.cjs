#!/usr/bin/env node
/**
 * Hook PostToolUse: avisa que hay que pasar el revisor-migraciones sobre un .sql
 * de migracion recien escrito.
 *
 * ! La salida es JSON con `additionalContext`: el texto plano de un PostToolUse no entra al contexto
 *   del agente, solo al log de depuracion. https://code.claude.com/docs/en/hooks
 *
 * ! Vive en un ARCHIVO y no inline en settings.json a proposito: la version inline
 *   era un `node -e` con regex adentro de un string JSON, y las barras invertidas
 *   se perdian entre capas de escape -> SyntaxError en cada corrida. Un hook que
 *   revienta no avisa: falla en silencio y parece que no habia nada que revisar.
 *
 * ! Tampoco usa python3: en Windows suele resolver a un shim de pyenv que no esta
 *   garantizado en otra maquina ni en CI. `node` es dependencia dura del repo.
 */
'use strict'

const { leerPayloadDeHook, rutaDelPayload } = require('./payload-hook.cjs')

const entrada = leerPayloadDeHook()
if (!entrada) process.exit(0) // sin payload o no es JSON: no es asunto nuestro

const archivo = rutaDelPayload(entrada)
if (!/supabase\/migrations(-draft)?\/[^/]+\.sql$/.test(archivo)) process.exit(0)

// `migrations/` = ya aplicada (la promueve promover-migracion.mjs) -> inmutable.
// `migrations-draft/` = borrador -> corregirlo ahi es lo correcto.
const yaAplicada = /supabase\/migrations\/[^/]+\.sql$/.test(archivo)

const texto = [
  `[MIGRATION-HOOK] Archivo: ${archivo}`,
  `[MIGRATION-HOOK] Es migracion YA APLICADA: ${yaAplicada}`,
  yaAplicada
    ? '[MIGRATION-HOOK] ACCION: invocar revisor-migraciones. Control 10 = ERROR: ' +
      'las migraciones aplicadas son inmutables; el cambio va en un borrador nuevo.'
    : '[MIGRATION-HOOK] ACCION: invocar revisor-migraciones sobre este borrador ' +
      '(12 controles). Control 10 = N/A: corregir el borrador es lo prescrito.',
].join('\n')

process.stdout.write(
  JSON.stringify({
    hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: texto },
  }) + '\n'
)
