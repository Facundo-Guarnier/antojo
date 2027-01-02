import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/roboto-flex'
import './index.css'
import { reportarError } from '@/errores'
import { ProveedorTema } from '@/lib/proveedor-tema'
import { SEMILLA_DEL_TEMA, SEMILLAS } from '@/lib/semillas'
import { iniciarTecladoEnPantalla } from '@/lib/teclado-en-pantalla'
import App from './App'

iniciarTecladoEnPantalla()

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  // Después de cargar: bajar lo de sin conexión no le tiene que sacar ancho de banda a lo que se está abriendo.
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .catch((error: unknown) => reportarError(error, { donde: 'service worker' }))
  })
}

createRoot(document.getElementById('root')!, {
  // React escribe el error entero en la consola, con el mensaje: puede traer un dato de la persona. En desarrollo se
  // deja; publicado, lo que atrapa un `ErrorBoundary` ya sale por `reportarError`.
  ...(import.meta.env.PROD
    ? {
        onCaughtError: () => {},
        onUncaughtError: (error, { componentStack }) =>
          reportarError(error, { donde: 'raiz', componentes: componentStack }),
      }
    : {}),
}).render(
  <StrictMode>
    {/* `public/tema-inicial.js` sale de `scriptAntiParpadeo()`: se regenera si acá se agregan `claves`,
        `modoPorDefecto`, `semillaPorDefecto` o `custom`, o si cambia `tema-dinamico.ts`. */}
    <ProveedorTema semillaDelTema={SEMILLA_DEL_TEMA} semillas={SEMILLAS}>
      <App />
    </ProveedorTema>
  </StrictMode>
)
