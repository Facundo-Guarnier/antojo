import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import pkg from './package.json' with { type: 'json' }
import { puertoDev } from './puerto-dev'

export default defineConfig(({ mode }) => ({
  // Tailwind 4 va como plugin de Vite: no hay `tailwind.config` ni `postcss.config`.
  plugins: [react(), tailwindcss()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  resolve: {
    // El mismo alias está en los tsconfig y en `vitest.config.ts`.
    alias: { '@': path.resolve(import.meta.dirname, 'src') },
  },
  server: {
    port: puertoDev(mode),
    // Con el puerto ocupado, Vite levantaría otro server en silencio: mejor que falle.
    strictPort: true,
  },
  build: {
    // `hidden`: genera los mapas (los usa `npm run verificar:bundle`) sin enlazarlos desde el JS publicado.
    sourcemap: 'hidden',
  },
}))
