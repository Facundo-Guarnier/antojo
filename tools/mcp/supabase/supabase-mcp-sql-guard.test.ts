import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

/**
 * Guard SQL del wrapper MCP.
 *
 * ⚠️ Este archivo probaba el modulo `supabase-mcp-sql-guard.cjs` cuando ESE MODULO NO LO
 * IMPORTABA NADIE: el wrapper vivo tenia su propio regex, mas debil, y los 4 tests verdes
 * de aca ⊥ tocaban una sola linea del codigo que realmente corria. Cobertura sobre codigo
 * muerto se lee igual que cobertura de verdad.
 *
 * Ahora el modulo ES el camino vivo (lo importa `supabase-mcp-wrapper.cjs`), y los casos
 * de abajo son los 4 bypass que se le colaban al regex viejo, medidos contra el codigo.
 * 🔗 `docs/auditoria-seguridad-2026-09.md` §D3.
 */
const require = createRequire(import.meta.url)
const {
  detectarDDL,
  detectarEscritura,
  buildSchemaChangeError,
} = require('../../../tools/mcp/supabase/supabase-mcp-sql-guard.cjs')

describe('detectarDDL — los 4 bypass del regex anclado', () => {
  it('multi-statement: el DDL ⊥ esta al principio del texto', () => {
    const r = detectarDDL('select 1; drop table miapp.projects;')
    expect(r.bloqueado).toBe(true)
    expect(r.razon).toBe('DROP')
  })

  it('`;` lider: el texto arranca con el separador', () => {
    const r = detectarDDL('; drop table miapp.projects;')
    expect(r.bloqueado).toBe(true)
    expect(r.razon).toBe('DROP')
  })

  it('bloque DO: esconde DDL adentro de SQL dinamico', () => {
    const r = detectarDDL("do $$ begin execute 'drop table miapp.projects'; end $$;")
    expect(r.bloqueado).toBe(true)
    expect(r.razon).toBe('DO')
  })

  it('SELECT ... INTO: crea una tabla pero arranca con `select`', () => {
    const r = detectarDDL('select * into miapp.robado from miapp.projects;')
    expect(r.bloqueado).toBe(true)
    expect(r.razon).toBe('SELECT INTO')
  })
})

describe('detectarDDL — DDL directo', () => {
  it.each([
    ['alter table miapp.projects add column foo text', 'ALTER'],
    ['truncate table miapp.projects', 'TRUNCATE'],
    ['create index on miapp.tasks (id)', 'CREATE'],
    ['grant all on schema miapp to anon', 'GRANT'],
    ['revoke execute on function miapp.f() from anon', 'REVOKE'],
    ['comment on table miapp.projects is $$x$$', 'COMMENT'],
  ])('bloquea %s', (sql, razon) => {
    const r = detectarDDL(sql)
    expect(r.bloqueado).toBe(true)
    expect(r.razon).toBe(razon)
  })

  it('nombra la SENTENCIA que disparo, ⊥ el principio del texto', () => {
    const r = detectarDDL('select 1; drop table miapp.projects;')
    // Sin esto, el mensaje mostraba el `select` inofensivo y mandaba a buscar al lugar
    // equivocado justo en el caso mas confuso (multi-statement).
    expect(r.sentencia).toContain('drop table')
    expect(r.sentencia).not.toContain('select 1')
  })
})

describe('detectarDDL — falsos positivos que hundieron al guard anterior', () => {
  // El guard "estricto" usaba /\bcreate\b/i SIN anclar: cualquier consulta que mencionara
  // la palabra en un dato quedaba bloqueada. Un guard que estorba se termina apagando.
  it.each([
    "select * from miapp.tasks where title = 'create something'",
    "select * from miapp.tasks where content like '%drop table%'",
    "select * from miapp.projects where title = 'grant access'",
    '-- drop table miapp.projects\nselect 1',
    '/* alter table x */ select 1',
    "select 'do $$ begin end $$' as texto",
  ])('deja pasar %s', (sql) => {
    expect(detectarDDL(sql).bloqueado).toBe(false)
  })

  it('un comentario de bloque ANIDADO ⊥ deja escapar el DDL', () => {
    // Con `indexOf('*/')` el comentario cerraba temprano y el `drop` quedaba afuera.
    expect(detectarDDL('/* /* x */ select 1 */ select 2').bloqueado).toBe(false)
    expect(detectarDDL('/* /* x */ */ drop table miapp.projects').bloqueado).toBe(true)
  })

  it('deja pasar lectura y escritura de DATOS (execute_sql es para eso)', () => {
    expect(detectarDDL('select * from miapp.projects').bloqueado).toBe(false)
    expect(detectarDDL("update miapp.projects set title = 'x' where id = 1").bloqueado).toBe(
      false
    )
    expect(detectarDDL("insert into miapp.projects (title) values ('x')").bloqueado).toBe(false)
  })
})

describe('detectarEscritura — capa del server de PROD', () => {
  it.each([
    ["insert into miapp.projects (title) values ('x')", 'INSERT'],
    ["update miapp.projects set title = 'x'", 'UPDATE'],
    ['delete from miapp.projects', 'DELETE'],
    ['copy miapp.projects to stdout', 'COPY'],
    ['call miapp.algo()', 'CALL'],
    ['set role postgres', 'SET ROLE'],
  ])('bloquea %s', (sql, razon) => {
    const r = detectarEscritura(sql)
    expect(r.bloqueado).toBe(true)
    expect(r.razon).toBe(razon)
  })

  it('bloquea una CTE que envuelve una escritura', () => {
    const r = detectarEscritura(
      'with borradas as (delete from miapp.projects returning *) select * from borradas'
    )
    expect(r.bloqueado).toBe(true)
    expect(r.razon).toBe('CTE con escritura')
  })

  it('incluye todo lo que es DDL', () => {
    expect(detectarEscritura('drop table miapp.projects').bloqueado).toBe(true)
  })

  it('deja pasar SELECT puro', () => {
    expect(detectarEscritura('select * from miapp.projects limit 10').bloqueado).toBe(false)
    expect(detectarEscritura('with x as (select 1) select * from x').bloqueado).toBe(false)
  })
})

describe('buildSchemaChangeError', () => {
  it('devuelve un error accionable que manda a migraciones', () => {
    const error = buildSchemaChangeError('CREATE')
    expect(error).toContain('CREATE')
    expect(error).toContain('db-new-migrations')
    expect(error).toContain('supa')
    expect(error).not.toContain('apply_migration')
  })
})
