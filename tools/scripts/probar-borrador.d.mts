export const PROJECT_ID: string
export const VERSION_BORRADOR: string
export function majorVersionDe(toml: string): string | null
export function configToml(majorVersion?: string | null): string
export function armarCarpeta(
  raiz: string,
  destino: string,
  desc: string,
  majorVersion?: string | null
): string
export function main(argv: string[], raiz?: string): number
