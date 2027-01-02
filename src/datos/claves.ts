import type { Momento } from '@/datos/registros'

/**
 * Las claves de la caché. Todas llevan la cuenta. `acceso` y `consentimiento` son las que usan `useAcceso` y `Puertas`.
 * Invalidar `alimentos`, `comidas`, `registros`, `recientes`, `dias`, `sensaciones`, `plan` o `eventos` alcanza a todas sus variantes.
 */
export const claves = {
  acceso: (cuenta: string) => ['acceso', cuenta] as const,
  consentimiento: (cuenta: string) => ['consentimiento', cuenta] as const,
  /** Fuera de `todo`: se mira sin consentimiento, después de borrar. */
  usoAntojo: (cuenta: string) => ['uso-antojo', cuenta] as const,
  todo: (cuenta: string) => ['antojo', cuenta] as const,
  preferencias: (cuenta: string) => ['antojo', cuenta, 'preferencias'] as const,
  alimentos: (cuenta: string) => ['antojo', cuenta, 'alimentos'] as const,
  alimentosArchivados: (cuenta: string) => ['antojo', cuenta, 'alimentos', 'archivados'] as const,
  comidas: (cuenta: string) => ['antojo', cuenta, 'comidas'] as const,
  comidasArchivadas: (cuenta: string) => ['antojo', cuenta, 'comidas', 'archivadas'] as const,
  registros: (cuenta: string) => ['antojo', cuenta, 'registros'] as const,
  registrosDelDia: (cuenta: string, dia: string) => ['antojo', cuenta, 'registros', dia] as const,
  recientes: (cuenta: string) => ['antojo', cuenta, 'recientes'] as const,
  recientesDe: (cuenta: string, momento: Momento) =>
    ['antojo', cuenta, 'recientes', momento] as const,
  dias: (cuenta: string) => ['antojo', cuenta, 'dias'] as const,
  dia: (cuenta: string, dia: string) => ['antojo', cuenta, 'dias', dia] as const,
  sensaciones: (cuenta: string) => ['antojo', cuenta, 'sensaciones'] as const,
  sensacionesDelDia: (cuenta: string, dia: string) =>
    ['antojo', cuenta, 'sensaciones', dia] as const,
  plan: (cuenta: string) => ['antojo', cuenta, 'plan'] as const,
  planEntre: (cuenta: string, desde: string, hasta: string) =>
    ['antojo', cuenta, 'plan', desde, hasta] as const,
  eventos: (cuenta: string) => ['antojo', cuenta, 'eventos'] as const,
  eventosEntre: (cuenta: string, desde: string, hasta: string) =>
    ['antojo', cuenta, 'eventos', desde, hasta] as const,
  evento: (cuenta: string, id: string) => ['antojo', cuenta, 'eventos', 'uno', id] as const,
  criterios: (cuenta: string) => ['antojo', cuenta, 'eventos', 'criterios'] as const,
  clavesIA: (cuenta: string) => ['antojo', cuenta, 'claves-ia'] as const,
  modelosIA: (cuenta: string) => ['antojo', cuenta, 'modelos-ia'] as const,
  tandas: (cuenta: string) => ['antojo', cuenta, 'tandas'] as const,
  lista: (cuenta: string) => ['antojo', cuenta, 'lista'] as const,
  objetivos: (cuenta: string) => ['antojo', cuenta, 'objetivos'] as const,
}
