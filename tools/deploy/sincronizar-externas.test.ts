import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

/**
 * Las COPIAS de migraciones externas (esquema con dueño) ⊥ pueden derivar del dueño sin que nadie
 * lo note: si `--verificar` miente, la base local de prueba corre SQL viejo. Sin red, dirs temporales.
 *
 * 🔗 `guarnold-hub/base-proyectos/docs/guides/despliegue-supabase.md` §Esquema compartido con dueño
 */

// La raíz se busca hacia arriba: este archivo vive en `tools/deploy/` en la plantilla y en
// `tests/unit/deploy/` en el piloto, y tiene que ser idéntico en los dos lados.
function raizDelRepo() {
  let d = dirname(fileURLToPath(import.meta.url))
  while (!existsSync(join(d, 'package.json'))) {
    const arriba = resolve(d, '..')
    if (arriba === d) throw new Error('⊥ encontré package.json')
    d = arriba
  }
  return d
}
const { planificarSincronizacion, resolverOrigen, correr } = await import(
  pathToFileURL(join(raizDelRepo(), 'tools/deploy/sincronizar-externas.mjs')).href
)

const RE = '_plataforma_'
let base: string
let repo: string
let dueno: string

/** Arma `<base>/repo` (este repo) y `<base>/dueno/supabase/migrations` (el dueño, repo hermano). */
function armar(externas: Record<string, unknown> | null | undefined) {
  repo = join(base, 'repo')
  dueno = join(base, 'dueno', 'supabase', 'migrations')
  mkdirSync(join(repo, 'supabase', 'migrations'), { recursive: true })
  mkdirSync(dueno, { recursive: true })
  if (externas !== undefined) {
    const migraciones = externas === null ? {} : { externas }
    writeFileSync(
      join(repo, 'supabase', 'despliegue.json'),
      JSON.stringify({ migraciones }, null, 2)
    )
  }
}
const enDueno = (a: string, t: string) => writeFileSync(join(dueno, a), t)
const enRepo = (a: string, t: string) => writeFileSync(join(repo, 'supabase', 'migrations', a), t)
const leerRepo = (a: string) => readFileSync(join(repo, 'supabase', 'migrations', a), 'utf8')
const existeRepo = (a: string) => existsSync(join(repo, 'supabase', 'migrations', a))
const EXT = { patron: RE, dueno: 'dueno' }

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'sincronizar-externas-'))
})
afterEach(() => {
  rmSync(base, { recursive: true, force: true })
})

describe('planificarSincronizacion', () => {
  it('clasifica nuevos, distintos, iguales y huérfanos, y solo mira los que matchean', () => {
    armar(EXT)
    enDueno('20261001000000_plataforma_a.sql', 'A')
    enDueno('20261001000001_plataforma_b.sql', 'B nuevo')
    enDueno('20261001000002_plataforma_c.sql', 'C igual')
    enDueno('20261001000003_otra_cosa.sql', 'no matchea')
    enRepo('20261001000000_plataforma_a.sql', 'A vieja')
    enRepo('20261001000002_plataforma_c.sql', 'C igual')
    enRepo('20261001000009_plataforma_huerfano.sql', 'solo local')
    enRepo('20261001000010_local_propia.sql', 'no matchea, no es asunto de esto')

    const plan = planificarSincronizacion(
      dueno,
      join(repo, 'supabase', 'migrations'),
      new RegExp(RE)
    )
    expect(plan.nuevos).toEqual(['20261001000001_plataforma_b.sql'])
    expect(plan.distintos).toEqual(['20261001000000_plataforma_a.sql'])
    expect(plan.iguales).toEqual(['20261001000002_plataforma_c.sql'])
    expect(plan.huerfanos).toEqual(['20261001000009_plataforma_huerfano.sql'])
  })
})

describe('resolverOrigen', () => {
  it('por defecto es el repo hermano del dueño', () => {
    const raiz = join(base, 'repo')
    expect(resolverOrigen(raiz, { dueno: 'repo-dueno' })).toBe(
      resolve(raiz, '..', 'repo-dueno', 'supabase', 'migrations')
    )
  })
  it('`origen` explícito gana sobre el hermano', () => {
    const raiz = join(base, 'repo')
    expect(resolverOrigen(raiz, { dueno: 'repo-dueno', origen: '../otro/mig' })).toBe(
      resolve(raiz, '../otro/mig')
    )
  })
})

describe('correr (sin flags)', () => {
  it('copia del dueño un archivo nuevo', () => {
    armar(EXT)
    enDueno('20261001000001_plataforma_b.sql', 'SQL B')
    const r = correr(join(base, 'repo'))
    expect(r.codigo).toBe(0)
    expect(leerRepo('20261001000001_plataforma_b.sql')).toBe('SQL B')
    expect(r.mensajes).toContain('copiado (nuevo): 20261001000001_plataforma_b.sql')
  })

  it('actualiza uno distinto al contenido del dueño', () => {
    armar(EXT)
    enDueno('20261002234342_plataforma_acceso.sql', 'NUEVO con to_regclass')
    enRepo('20261002234342_plataforma_acceso.sql', 'VIEJO')
    const r = correr(join(base, 'repo'))
    expect(r.codigo).toBe(0)
    expect(leerRepo('20261002234342_plataforma_acceso.sql')).toBe('NUEVO con to_regclass')
    expect(r.mensajes).toContain('actualizado (distinto): 20261002234342_plataforma_acceso.sql')
  })

  it('ignora los iguales y no toca archivos que no matchean', () => {
    armar(EXT)
    enDueno('20261001000000_plataforma_a.sql', 'A')
    enRepo('20261001000000_plataforma_a.sql', 'A')
    enRepo('20261001000010_local_propia.sql', 'propia')
    const r = correr(join(base, 'repo'))
    expect(r.codigo).toBe(0)
    expect(r.mensajes).toEqual(['al día: 1 copias externas iguales a dueno'])
    expect(leerRepo('20261001000010_local_propia.sql')).toBe('propia')
  })

  it('informa un huérfano y NO lo borra', () => {
    armar(EXT)
    enRepo('20261001000009_plataforma_huerfano.sql', 'solo local')
    const r = correr(join(base, 'repo'))
    expect(r.codigo).toBe(0)
    expect(existeRepo('20261001000009_plataforma_huerfano.sql')).toBe(true)
    expect(r.mensajes.join('\n')).toMatch(/huérfano.*20261001000009_plataforma_huerfano\.sql/)
  })
})

describe('correr --verificar', () => {
  it('sale 0 si todo está igual, sin escribir', () => {
    armar(EXT)
    enDueno('20261001000000_plataforma_a.sql', 'A')
    enRepo('20261001000000_plataforma_a.sql', 'A')
    const r = correr(join(base, 'repo'), { verificar: true })
    expect(r.codigo).toBe(0)
    expect(r.mensajes[0]).toMatch(/^OK: 1 copias/)
  })

  it('sale 1 con nuevo, distinto y huérfano, y no escribe nada', () => {
    armar(EXT)
    enDueno('20261001000000_plataforma_a.sql', 'A dueño')
    enDueno('20261001000001_plataforma_b.sql', 'B')
    enRepo('20261001000000_plataforma_a.sql', 'A local')
    enRepo('20261001000009_plataforma_huerfano.sql', 'H')
    const r = correr(join(base, 'repo'), { verificar: true })
    expect(r.codigo).toBe(1)
    const texto = r.mensajes.join('\n')
    expect(texto).toMatch(/nuevo \(falta copiar\): 20261001000001_plataforma_b\.sql/)
    expect(texto).toMatch(/distinto del dueño: 20261001000000_plataforma_a\.sql/)
    expect(texto).toMatch(/huérfano.*20261001000009_plataforma_huerfano\.sql/)
    expect(existeRepo('20261001000001_plataforma_b.sql')).toBe(false)
    expect(leerRepo('20261001000000_plataforma_a.sql')).toBe('A local')
  })
})

describe('casos de borde', () => {
  it('sin migraciones.externas: mensaje y exit 0', () => {
    armar(null)
    const r = correr(join(base, 'repo'))
    expect(r.codigo).toBe(0)
    expect(r.mensajes[0]).toMatch(/nada que sincronizar/)
  })

  it('despliegue.json ⊥ existe: también exit 0 sin ruido', () => {
    armar(undefined)
    const r = correr(join(base, 'repo'))
    expect(r.codigo).toBe(0)
    expect(r.mensajes[0]).toMatch(/nada que sincronizar/)
  })

  it('origen ausente: aviso y exit 0, sin tocar nada', () => {
    armar({ patron: RE, dueno: 'no-existe' })
    enRepo('20261001000009_plataforma_huerfano.sql', 'H')
    const r = correr(join(base, 'repo'), { verificar: true })
    expect(r.codigo).toBe(0)
    expect(r.mensajes[0]).toMatch(/⊥ está/)
    expect(existeRepo('20261001000009_plataforma_huerfano.sql')).toBe(true)
  })

  it('patrón inválido: exit 1 con el motivo', () => {
    armar({ patron: '([', dueno: 'dueno' })
    const r = correr(join(base, 'repo'))
    expect(r.codigo).toBe(1)
    expect(r.mensajes[0]).toMatch(/patron ⊥ es un regex válido/)
  })

  it('usa `origen` cuando está declarado', () => {
    armar({ patron: RE, dueno: 'dueno', origen: '../dueno/supabase/migrations' })
    enDueno('20261001000001_plataforma_b.sql', 'B')
    const r = correr(join(base, 'repo'))
    expect(r.codigo).toBe(0)
    expect(leerRepo('20261001000001_plataforma_b.sql')).toBe('B')
  })
})
