import { ClaudeAdapter } from './llm/claude.ts'
import { GeminiAdapter } from './llm/gemini.ts'
import { GrokAdapter } from './llm/grok.ts'
import { OpenRouterAdapter } from './llm/openrouter.ts'
import type { LLMProvider } from './llm/types.ts'

export type ProveedorIA = 'openrouter' | 'gemini' | 'claude' | 'grok'

/** Los mismos que el CHECK de `claves_ia` y `modelos_ia`. */
const PROVEEDORES: Readonly<
  Record<ProveedorIA, { nombre: string; Adaptador: new (clave: string) => LLMProvider }>
> = {
  openrouter: { nombre: 'OpenRouter', Adaptador: OpenRouterAdapter },
  gemini: { nombre: 'Gemini', Adaptador: GeminiAdapter },
  claude: { nombre: 'Claude', Adaptador: ClaudeAdapter },
  grok: { nombre: 'Grok', Adaptador: GrokAdapter },
}

export const esProveedor = (valor: unknown): valor is ProveedorIA =>
  typeof valor === 'string' && Object.hasOwn(PROVEEDORES, valor)

export const nombreDe = (proveedor: ProveedorIA): string => PROVEEDORES[proveedor].nombre

export const conectar = (proveedor: ProveedorIA, clave: string): LLMProvider =>
  new PROVEEDORES[proveedor].Adaptador(clave)
