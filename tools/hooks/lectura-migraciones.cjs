#!/usr/bin/env node
/**
 * Hook PostToolUse sobre Read/Grep/Glob: si el agente esta LEYENDO migraciones ya
 * aplicadas, le recuerda que para saber como esta algo HOY se le pregunta a la BASE.
 *
 * Por que existe: reconstruir el estado actual sumando los diffs de N migraciones es
 * donde el agente se equivoca — y quema muchisimo contexto para llegar a una respuesta
 * PEOR que una sola query. Medido en un proyecto: 346 policies y 441 funciones vivas,
 * acumuladas en 511 migraciones. Nadie hace esa suma bien de cabeza.
 *
 * ! Avisa, ⊥ bloquea. Leer una migracion es LEGITIMO para: entender POR QUE algo quedo
 *   asi, ver cuando cambio, o copiar un patron para escribir la proxima. Lo que ⊥ sirve
 *   es usarlas para saber COMO ESTA hoy. El hook ⊥ puede distinguir la intencion, asi
 *   que informa y deja decidir.
 *
 * ! La salida es JSON con `additionalContext`: el texto plano de un PostToolUse no entra al contexto
 *   del agente, solo al log de depuracion. https://code.claude.com/docs/en/hooks
 *
 * ! No usa python3: en Windows suele resolver a un shim de pyenv que ⊥ esta garantizado.
 */
'use strict'

const fs = require('node:fs')
const path = require('node:path')
const { leerPayloadDeHook, camposDeRuta } = require('./payload-hook.cjs')

/** Donde dejan los tipos generados los repos del owner. Solo se nombra el que existe. */
const TIPOS = ['src/integrations/supabase/types.ts', 'src/types/database.types.ts']

const entrada = leerPayloadDeHook()
if (!entrada) process.exit(0)

// Read usa file_path; Grep/Glob usan path/pattern.
const campos = camposDeRuta(entrada)
if (!campos.length) process.exit(0)

// Solo migraciones APLICADAS. Un borrador en migrations-draft/ se lee y edita: es el flujo.
//
// ! El `(\/|$)` ⊥ es adorno: Grep pasa el directorio SIN barra final
//   (`path: "supabase/migrations"`), que es el caso mas comun de grepear migraciones.
//   Exigiendo la barra, justo ese se escapaba.
const esAplicada = (p) => /supabase\/migrations(\/|$)/.test(p) && !/migrations-draft/.test(p)
if (!campos.some(esAplicada)) process.exit(0)

const raiz = process.env.CLAUDE_PROJECT_DIR || entrada.cwd || process.cwd()
const tipos = TIPOS.find((t) => fs.existsSync(path.join(raiz, t)))

const texto = [
  '[MIGRACIONES] Estas leyendo migraciones YA APLICADAS.',
  '',
  'Si lo que necesitas es saber COMO ESTA algo HOY, esta es la fuente equivocada:',
  'una tabla con N migraciones encima tiene columnas agregadas, renombradas y',
  'borradas. Preguntale a la BASE (MCP de solo lectura, o la local levantada con supa):',
  '',
  "  estructura de una tabla   -> list_tables({schemas:['<esquema de la app>']})",
  "  policies RLS vivas        -> execute_sql: select * from pg_policies where tablename='X'",
  '  existe la fn / que hace   -> execute_sql: select pg_get_functiondef(oid) from pg_proc ...',
  '  valores de un enum        -> execute_sql: select enumlabel from pg_enum ...',
  '  triggers de una tabla     -> execute_sql: select * from pg_trigger where not tgisinternal',
  '',
  'En produccion, cada execute_sql pide confirmacion del owner. list_tables y la base local, no.',
  '',
  tipos
    ? `Sin acceso a la BD -> usa ${tipos} (tipos generados; pueden estar atrasados)`
    : 'Sin acceso a la BD, las migraciones son lo unico que hay: leelas todas en orden',
  'y aclara en la respuesta que NO esta verificado contra la BD.',
  '',
  'Leer la migracion SI corresponde para: por que quedo asi, cuando cambio, o copiar',
  'un patron para escribir la proxima. En esos casos, segui.',
].join('\n')

process.stdout.write(
  JSON.stringify({
    hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: texto },
  }) + '\n'
)
