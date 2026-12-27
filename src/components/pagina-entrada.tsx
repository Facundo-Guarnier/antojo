import * as React from 'react'

import { cn } from '@/lib/utils'
import { cardVariants } from '@/components/ui/card'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { MarcaApp, type Marca } from '@/components/marca-app'

type PaginaEntradaProps = Omit<React.ComponentProps<'main'>, 'title'> & {
  marca: Marca
  /** Título de la pantalla (`h1`, `headline-sm`, sin ícono). */
  titulo: React.ReactNode
  /** Una o dos líneas de contexto (`body-md on-surface-variant`). */
  descripcion?: React.ReactNode
  /**
   * Error que no es de un campo (credenciales inválidas, falla del servidor). Va en un `alert`
   * `error-container` dentro de la card, arriba de las acciones.
   */
  error?: React.ReactNode
  /** Botón principal `filled` a ancho completo. */
  acciones?: React.ReactNode
  /** Enlaces secundarios (`Button variant="text"`), centrados debajo: usar `EnlacesEntrada`. */
  enlaces?: React.ReactNode
  /** Contenido debajo de la card (pie de marca, aviso legal). */
  pie?: React.ReactNode
  /** Campos del formulario (o un estado de carga). */
  children?: React.ReactNode
}

/**
 * Pantallas sin sesión (entrar, registrarse, recuperar, autorizar) — anatomía §4.
 *
 * Fondo `surface`, contenido centrado. Arriba, la marca (logo 48 y nombre). Debajo, una card
 * `elevated` de forma `lg`, 448 px de ancho máximo y padding 24 (16 en compacto) con el `h1`, la
 * descripción, los campos, el error, el botón principal y los enlaces. Sin navegación.
 *
 * Es el `<main>` de la página: no se anida dentro de otro. El formulario lo arma la app
 * (`<form>` como hijo o envolviendo la página).
 */
function PaginaEntrada({
  marca,
  titulo,
  descripcion,
  error,
  acciones,
  enlaces,
  pie,
  children,
  className,
  ...props
}: PaginaEntradaProps) {
  const idTitulo = React.useId()
  return (
    <main
      data-slot="pagina-entrada"
      className={cn(
        'flex min-h-dvh flex-col items-center justify-start bg-surface px-4 pt-8 pb-[max(2.5rem,var(--flotante-en-contenido,var(--flotante-alto,0px)))] text-on-surface min-[600px]:justify-center min-[600px]:py-10',
        className
      )}
      {...props}
    >
      <div className="flex w-full max-w-md flex-col items-center gap-6">
        <MarcaApp marca={marca} orientacion="vertical" />
        <section
          aria-labelledby={idTitulo}
          data-slot="pagina-entrada-card"
          className={cn(
            cardVariants({ variant: 'elevated' }),
            'flex w-full flex-col gap-4 rounded-xl p-4 min-[600px]:p-6'
          )}
        >
          <div className="flex flex-col gap-2">
            <h1 id={idTitulo} className="text-m3-headline-sm text-on-surface">
              {titulo}
            </h1>
            {descripcion ? (
              <div className="text-m3-body-md text-on-surface-variant">{descripcion}</div>
            ) : null}
          </div>
          {children}
          {error ? (
            <Alert variant="destructive" data-slot="pagina-entrada-error">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
          {acciones ? (
            <div className="flex flex-col gap-2 [&>[data-slot=button]]:w-full">{acciones}</div>
          ) : null}
          {enlaces}
        </section>
        {pie}
      </div>
    </main>
  )
}

/** Enlaces secundarios de la card de entrada: botones `text` centrados, uno debajo del otro. */
function EnlacesEntrada({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="enlaces-entrada"
      className={cn('flex flex-col items-center gap-1', className)}
      {...props}
    />
  )
}

/** Divisor «o» entre el botón principal y una alternativa (entrar con otro método). */
function SeparadorEntrada({ className, children = 'o', ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="separador-entrada"
      role="separator"
      className={cn(
        'flex items-center gap-3 text-m3-body-sm text-on-surface-variant before:h-px before:flex-1 before:bg-outline-variant after:h-px after:flex-1 after:bg-outline-variant',
        className
      )}
      {...props}
    >
      {children}
    </div>
  )
}

export { PaginaEntrada, EnlacesEntrada, SeparadorEntrada, type PaginaEntradaProps }
