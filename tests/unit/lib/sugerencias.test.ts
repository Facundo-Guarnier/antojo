import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { TIPOS_DE_EVENTO, type TipoDeEvento } from '@/datos/eventos'
import { SUGERENCIAS, sugerenciasDelDia, sugerenciasDelTipo } from '@/lib/sugerencias'

const HOY = '2026-03-10'
const MANANA = '2026-03-11'
const ids = (lista: { id: string }[]) => lista.map((s) => s.id)
const el = (dia: string, ...tipos: TipoDeEvento[]) => tipos.map((tipo) => ({ dia, tipo }))

describe('las sugerencias', () => {
  it('cada texto y cada fuente están en docs/evidencia.md', () => {
    const evidencia = readFileSync(
      path.resolve(import.meta.dirname, '../../../docs/evidencia.md'),
      'utf8'
    ).replace(/\s+/g, ' ')
    for (const { id, texto, fuentes } of SUGERENCIAS) {
      expect(evidencia, id).toContain(texto)
      expect(fuentes.length, id).toBeGreaterThan(0)
      for (const { url } of fuentes) expect(evidencia, `${id} ${url}`).toContain(url)
    }
  })

  it('las de la noche anterior salen un día antes, y las otras el mismo día', () => {
    expect(ids(sugerenciasDelDia(HOY, el(MANANA, 'exigente')))).toEqual([
      'cafe-temprano',
      'noche-sin-alcohol',
    ])
    expect(sugerenciasDelDia(HOY, el(HOY, 'exigente'))).toEqual([])
    expect(sugerenciasDelDia(HOY, el(MANANA, 'cita'))).toEqual([])
    expect(ids(sugerenciasDelDia(HOY, el(HOY, 'entrenamiento')))).toEqual(['antes-de-entrenar'])
  })

  it('dos eventos que piden lo mismo no la repiten', () => {
    const varias = ids(sugerenciasDelDia(HOY, el(HOY, 'cita', 'intimo')))
    expect(varias).toContain('ajo')
    expect(new Set(varias).size).toBe(varias.length)
  })

  it('de un tipo, las del mismo día van primero, y «otro» no tiene ninguna', () => {
    expect(sugerenciasDelTipo('reunion').map((s) => s.cuando)).toEqual([
      'mismo-dia',
      'mismo-dia',
      'dia-anterior',
      'dia-anterior',
    ])
    expect(sugerenciasDelTipo('otro')).toEqual([])
  })

  it('ninguna promete efectos ni reta', () => {
    const textos = TIPOS_DE_EVENTO.flatMap(sugerenciasDelTipo).map((s) => s.texto)
    for (const texto of textos) expect(texto).not.toMatch(/te causa|te pasaste|afrodis|prohibid/i)
  })
})
