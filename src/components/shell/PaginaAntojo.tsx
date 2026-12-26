import { ArrowLeft } from 'lucide-react'
import type { ComponentProps } from 'react'
import { Link } from 'react-router-dom'
import { PageShell } from '@/components/page-shell'
import { IconButton } from '@/components/ui/icon-button'

type Props = Omit<ComponentProps<typeof PageShell>, 'barraInferior' | 'leading'> & {
  /** Solo en pantallas de detalle: a dónde vuelve la flecha y cómo se llama. */
  volver?: { a: string; etiqueta: string }
}

/** El encabezado y el contenedor de toda pantalla con sesión. Le reserva el lugar a la barra inferior. */
export function PaginaAntojo({ volver, ...props }: Props) {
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
