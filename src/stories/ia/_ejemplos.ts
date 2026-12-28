import type { QueryKey } from '@tanstack/react-query'
import { claves } from '@/datos/claves'
import type { ClaveIA, ModeloIA } from '@/datos/ia'

/** Inventados: ninguna pista sale de una clave de verdad. */
export const CLAVES_IA: ClaveIA[] = [
  { proveedor: 'gemini', pista: '1234', updated_at: '2026-03-09T12:00:00Z' },
  { proveedor: 'openrouter', pista: 'wxyz', updated_at: '2026-03-09T12:00:00Z' },
]

export const MODELOS_IA: ModeloIA[] = [
  {
    id: 'm-gemini',
    proveedor: 'gemini',
    modelo: 'gemini-3.8-flash',
    nombre: 'El de siempre',
    predeterminado: true,
    probado_en: '2026-03-10T12:00:00Z',
  },
  {
    id: 'm-largo',
    proveedor: 'openrouter',
    modelo: 'empresa-inventada/un-modelo-con-un-id-larguisimo-que-no-entra-en-una-linea',
    nombre: null,
    predeterminado: false,
    probado_en: null,
  },
  {
    id: 'm-claude',
    proveedor: 'claude',
    modelo: 'claude-sonnet-5-6',
    nombre: null,
    predeterminado: false,
    probado_en: null,
  },
]

export const datosDeIA = (
  misClaves: ClaveIA[] = CLAVES_IA,
  modelos: ModeloIA[] = MODELOS_IA
): [QueryKey, unknown][] => [
  [claves.clavesIA('u1'), misClaves],
  [claves.modelosIA('u1'), modelos],
]
