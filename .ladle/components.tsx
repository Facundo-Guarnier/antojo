import type { GlobalProvider } from '@ladle/react'
import '@fontsource-variable/roboto-flex'
import '../src/index.css'
import { TooltipProvider } from '../src/components/ui/tooltip'
import { ProveedorTema } from '../src/lib/proveedor-tema'
import { SEMILLA_DEL_TEMA, SEMILLAS } from '../src/lib/semillas'

/**
 * Lo que `src/main.tsx` y `src/App.tsx` montan alrededor de todas las pantallas. El botón de tema de Ladle decide el
 * modo con el que arranca cada story. Este archivo no tiene recarga en caliente: al editarlo, reiniciar Ladle.
 *
 * El fondo va con `style`: Tailwind solo busca clases en `src/`.
 */
export const Provider: GlobalProvider = ({ children, globalState }) => {
  const modo = globalState.theme === 'dark' ? 'oscuro' : 'claro'
  return (
    <ProveedorTema
      key={modo}
      modoPorDefecto={modo}
      semillaDelTema={SEMILLA_DEL_TEMA}
      semillas={SEMILLAS}
      persistir={false}
    >
      <TooltipProvider>
        <div
          style={{
            minHeight: '100vh',
            background: 'hsl(var(--md-surface))',
            color: 'hsl(var(--md-on-surface))',
          }}
        >
          {children}
        </div>
      </TooltipProvider>
    </ProveedorTema>
  )
}
