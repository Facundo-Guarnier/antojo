import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { reportarError, resumirError } from '@/errores'

interface Props {
  children: ReactNode
  /** Qué parte de la app rompió: `raiz`, `ruta /comidas`. */
  nombre: string
}

interface State {
  error: unknown
  roto: boolean
}

/**
 * Atrapa un error al dibujar y muestra algo en vez de dejar la pantalla en blanco. No atrapa eventos, `setTimeout` ni
 * promesas. No se limpia solo: el de cada pantalla lleva `key` con la ruta.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, roto: false }

  static getDerivedStateFromError(error: unknown): State {
    return { error, roto: true }
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    reportarError(error, { donde: this.props.nombre, componentes: info.componentStack })
  }

  private reintentar = () => this.setState({ error: null, roto: false })

  render() {
    if (!this.state.roto) return this.props.children
    // Este detalle es para copiarlo y mandarlo: lleva lo mismo que un reporte, no el mensaje original.
    const { tipo, codigo, pila } = resumirError(this.state.error, { donde: this.props.nombre })

    return (
      <div
        role="alert"
        className="flex min-h-[50vh] flex-col items-center justify-center gap-4 p-6 text-center text-on-surface"
      >
        <div className="flex flex-col gap-2">
          <h2 className="text-m3-headline-sm">Algo se rompió en esta pantalla</h2>
          <p className="max-w-md text-m3-body-md text-on-surface-variant">
            Lo que ya guardaste no se pierde. Podés reintentar y, si vuelve a pasar, recargar.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="text" onClick={() => window.location.reload()}>
            Recargar
          </Button>
          <Button onClick={this.reintentar}>Reintentar</Button>
        </div>
        <details className="max-w-full text-left">
          <summary className="state-layer cursor-pointer rounded-md px-3 py-3 text-m3-label-lg text-on-surface-variant focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-hidden">
            Detalle técnico
          </summary>
          <pre className="mt-2 max-w-full overflow-x-auto rounded-md bg-surface-container-highest p-3 text-m3-body-sm">
            {[`${tipo}${codigo ? ` ${codigo}` : ''} en ${this.props.nombre}`, ...pila].join('\n')}
          </pre>
        </details>
      </div>
    )
  }
}
