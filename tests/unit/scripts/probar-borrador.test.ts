import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  armarCarpeta,
  configToml,
  main,
  majorVersionDe,
} from '../../../tools/scripts/probar-borrador.mjs'

const falso = vi.hoisted(() => ({ ejecutarCli: vi.fn(), spawnSync: vi.fn() }))
vi.mock('node:child_process', async (original) => ({
  ...(await original<typeof import('node:child_process')>()),
  spawnSync: falso.spawnSync,
}))
vi.mock('../../../tools/scripts/stack-local.mjs', () => ({
  comandoDocker: (args: string[]) => ['docker', args],
  contenedorDb: (id: string) => `supabase_db_${id}`,
  ejecutarCli: falso.ejecutarCli,
}))

let raiz: string
let destino: string

beforeEach(() => {
  raiz = mkdtempSync(path.join(tmpdir(), 'borrador-raiz-'))
  destino = mkdtempSync(path.join(tmpdir(), 'borrador-destino-'))
  mkdirSync(path.join(raiz, 'supabase', 'migrations'), { recursive: true })
  mkdirSync(path.join(raiz, 'supabase', 'migrations-draft'), { recursive: true })
  writeFileSync(path.join(raiz, 'supabase', 'migrations', '20260101000000_a.sql'), 'select 1;')
  writeFileSync(path.join(raiz, 'supabase', 'migrations-draft', 'mi_cambio.sql'), 'select 2;')
})

afterEach(() => {
  rmSync(raiz, { recursive: true, force: true })
  rmSync(destino, { recursive: true, force: true })
})

describe('armarCarpeta', () => {
  it('copia las migraciones y le pone al borrador una versión que va última', () => {
    const nombre = armarCarpeta(raiz, destino, 'mi_cambio')

    expect(nombre).toBe('99999999999999_mi_cambio.sql')
    expect(readdirSync(path.join(destino, 'supabase', 'migrations')).sort()).toEqual([
      '20260101000000_a.sql',
      '99999999999999_mi_cambio.sql',
    ])
    expect(readFileSync(path.join(destino, 'supabase', 'config.toml'), 'utf8')).toContain(
      'project_id = "antojo-verif-borrador"'
    )
  })

  it('falla si el borrador no existe o el nombre no es snake_case', () => {
    expect(() => armarCarpeta(raiz, destino, 'otro')).toThrow(/no existe/)
    expect(() => armarCarpeta(raiz, destino, '../x')).toThrow(/snake_case/)
  })
})

describe('configToml', () => {
  it('usa puertos propios y solo declara major_version si guarnold-id lo declara', () => {
    expect(configToml()).toContain('port = 55995\nshadow_port = 55993\n')
    expect(configToml()).not.toContain('major_version')
    expect(configToml(majorVersionDe('[db]\nmajor_version = 17\n'))).toContain('major_version = 17')
  })
})

describe('main', () => {
  let prendido: string
  let psql: number
  const comandos = () => falso.ejecutarCli.mock.calls.map(([args]) => args.join(' '))

  beforeEach(() => {
    prendido = ''
    psql = 0
    falso.ejecutarCli.mockReset()
    falso.spawnSync.mockReset().mockImplementation((_cmd: string, args: string[]) => ({
      status: args[0] === 'exec' ? psql : 0,
      stdout: args[0] === 'ps' ? prendido : '',
    }))
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('arranca la base, corre el --sql y la apaga', () => {
    const sql = path.join(raiz, 'prueba.sql')
    writeFileSync(sql, 'select 4;')

    expect(main(['mi_cambio', '--sql', sql], raiz)).toBe(0)
    expect(comandos()).toEqual(['status', 'stop --no-backup', 'db start', 'stop --no-backup'])
    expect(falso.spawnSync.mock.calls.at(-1)?.[1][0]).toBe('exec')
  })

  it('si la base ya está prendida no la apaga', () => {
    prendido = 'supabase_db_antojo-verif-borrador\n'

    expect(main(['mi_cambio'], raiz)).toBe(1)
    expect(comandos()).toEqual(['status'])
  })

  it('sale con 1 y apaga igual si la migración o el SQL fallan', () => {
    falso.ejecutarCli.mockImplementation((args: string[]) => {
      if (args[0] === 'db') throw new Error('falló la migración')
    })
    expect(main(['mi_cambio'], raiz)).toBe(1)
    expect(comandos().at(-1)).toBe('stop --no-backup')

    falso.ejecutarCli.mockReset()
    psql = 3
    expect(
      main(
        ['mi_cambio', '--sql', path.join(raiz, 'supabase', 'migrations', '20260101000000_a.sql')],
        raiz
      )
    ).toBe(1)
    expect(comandos().at(-1)).toBe('stop --no-backup')
  })

  it('con argumentos mal puestos no arranca nada', () => {
    expect(main([], raiz)).toBe(2)
    expect(main(['mi_cambio', '--sql'], raiz)).toBe(2)
    expect(falso.ejecutarCli).not.toHaveBeenCalled()
  })
})
