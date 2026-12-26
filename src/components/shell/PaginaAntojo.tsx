import { ArrowLeft } from 'lucide-react'
import { useEffect, type ComponentProps } from 'react'
import { Link } from 'react-router-dom'
import { PageShell } from '@/components/page-shell'
import { IconButton } from '@/components/ui/icon-button'
import { MARCA } from '@/lib/marca'

type Props = Omit<ComponentProps<typeof PageShell>, 'barraInferior' | 'leading'> & {
  /** Solo en pantallas de detalle: a dónde vuelve la flecha y cómo se llama. */
  volver?: { a: string; etiqueta: string }
  /** El de la pestaña del navegador. Queda en el historial: ni nombres de comidas ni nada de lo que se cargó. */
  tituloDeLaPestana: string
}

/** El encabezado y el contenedor de toda pantalla con sesión. Le reserva el lugar a la barra inferior. */
export function PaginaAntojo({ volver, tituloDeLaPestana, ...props }: Props) {
  useEffect(() => {
    document.title = `${tituloDeLaPestana} · ${MARCA.nombre}`
    return () => {
      document.title = MARCA.nombre
    }
  }, [tituloDeLaPestana])

  return (
    <PageShell
      barraInferior
      leading={
        volver ? (
          <IconButton asChild aria-label={volver.etiqueta}>
            <Link to={volver.a}>
              <ArrowLeft aria-hidden="true" />
            </Link>
          </IconButton>
        ) : undefined
      }
      {...props}
    />
  )
}
