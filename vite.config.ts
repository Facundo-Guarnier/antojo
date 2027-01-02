import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import pkg from './package.json' with { type: 'json' }
import { puertoDev } from './puerto-dev'
import { servirHeadersEnPreview } from './tools/headers/preview-headers'
import { inyectarVersionEnSW } from './version-sw'

// `APP_VERSION` la pone `tests/pwa/actualizacion.test.ts` para simular una versión nueva.
const version = process.env.APP_VERSION ?? pkg.version

export default defineConfig(({ mode }) => ({
  // Tailwind 4 va como plugin de Vite: no hay `tailwind.config` ni `postcss.config`.
  // `vite preview` sirve las cabeceras de `public/_headers`: una CSP que rompe la app se ve antes de publicar.
  plugins: [react(), tailwindcss(), servirHeadersEnPreview(), inyectarVersionEnSW(version)],
  define: { __APP_VERSION__: JSON.stringify(version) },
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
