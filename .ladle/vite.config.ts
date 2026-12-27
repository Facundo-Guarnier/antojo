import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import pkg from '../package.json' with { type: 'json' }

/** El Vite del catálogo. Ladle suma su propio plugin de React: con el de la app habría dos. */
export default {
  plugins: [tailwindcss()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  resolve: { alias: { '@': path.resolve(import.meta.dirname, '../src') } },
  cacheDir: path.resolve(import.meta.dirname, '../node_modules/.vite-ladle'),
}
