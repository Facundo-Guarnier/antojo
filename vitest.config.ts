import { defineConfig } from 'vitest/config'
import path from 'node:path'
import pkg from './package.json' with { type: 'json' }

// Tests unitarios e integración (jsdom). Dos grupos ⊥ se colectan acá.
const EXCLUIDOS = [
  '**/node_modules/**',
  '**/dist/**',
  // 1. Tienen su propio runner: Playwright (importan `@playwright/test` y revientan al colectarse) y los que
  //    van contra la base local.
  'tests/e2e/**',
  'tests/pwa/**',
  'tests/rls/**',
  'tools/e2e/**',
  'tools/pwa/e2e/**',
  'tools/headers/csp.test.ts',
  'tools/testing/**',
  // 2. Vienen con una pieza que se COPIA (a `src/`, `public/` o `supabase/functions/`) e importan el código ya
  //    copiado: desde `tools/` ⊥ lo encuentran. Al instalar la pieza, su test va a `tests/unit/` y corre ahí
  //    (el README de cada carpeta dice dónde).
  'tools/analitica/**',
  'tools/errores/**',
  'tools/i18n/**',
  'tools/llm/**',
  'tools/paginacion/**',
  'tools/pwa/**',
  'tools/react/**',
  'tools/tour/**',
  // Lee `supabase/config.toml` y las functions: se copia con la primera edge function.
  'tools/edge/**',
  // Exige que existan todas las carpetas del script `lint`, y un proyecto nuevo todavía ⊥ tiene `e2e/` ni
  // `scripts/`: se copia al ajustar ese script.
  'tools/scripts/alcance-lint.test.ts',
]

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['tests/setup.ts'],
    // Fijas: sin esto un test pasaría en una máquina con `.env` y fallaría en CI, o tocaría la base de ese `.env`.
    env: {
      VITE_SUPABASE_URL: 'http://localhost:54321',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'clave-de-prueba',
      VITE_CUENTA_URL: '',
    },
    // `@material/material-color-utilities` publica ESM con imports internos sin extensión, que Node no resuelve: se procesa
    // con Vite. Lo traen los ítems `selector-tema` y `tema-dinamico` del registro; sin esto falla todo test que importe la
    // app. Si el paquete no está instalado, no hace nada.
    server: { deps: { inline: ['@material/material-color-utilities'] } },
    // Los de `tools/` prueban scripts que se quedan ahí (despliegue, documentación, lockfile, SEO, guard SQL).
    include: [
      'tests/**/*.test.{ts,tsx}',
      'tools/**/*.test.{ts,tsx,mjs,cjs}',
      'tools/catalogo/*.test.mjs',
    ],
    exclude: EXCLUIDOS,
    // Con la PC ocupada, las pruebas de pantalla pasan los 5 s por defecto sin que nada esté mal, y las de
    // `tools/` lanzan un `node` aparte.
    testTimeout: 60_000,
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      reportsDirectory: './coverage',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.d.ts', 'src/**/*.test.{ts,tsx}'],
    },
  },
})
