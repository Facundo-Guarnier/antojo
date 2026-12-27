import * as React from 'react'
import { X } from 'lucide-react'

import { useTextos } from '@/lib/textos'
import { cn } from '@/lib/utils'

/**
 * Barra de búsqueda Material 3: píldora de 56 px en `surface-container-high`, ícono al inicio y
 * contenido opcional al final. Es un `<input type="search">` real. Con `readOnly` y `onClick`
 * sirve de disparador (por ejemplo, de una paleta de comandos).
 *
 * `aria-label` es obligatorio: el placeholder no es un nombre accesible confiable.
 */
type SearchBarProps = Omit<React.ComponentProps<'input'>, 'type'> & {
  'aria-label': string
  leadingIcon?: React.ReactNode
  trailing?: React.ReactNode
  /**
   * Si se pasa, aparece un botón para borrar cuando el campo tiene valor (reemplaza al nativo,
   * que se oculta). Al usarlo, el foco pasa al campo.
   */
  onClear?: () => void
  /** Nombre accesible del botón de borrar. Por defecto, el texto `borrarBusqueda` de los textos. */
  clearLabel?: string
  /** Clases del contenedor (las de `className` van al input). */
  containerClassName?: string
}

/** Solo se limpia un campo con valor: el botón sigue al valor que decide el padre. */
function hayValor(value: unknown, defaultValue: unknown): boolean {
  const v = value ?? defaultValue
  return v !== undefined && v !== null && String(v).length > 0
}

function SearchBar({
  className,
  containerClassName,
  leadingIcon,
  trailing,
  onClear,
  clearLabel,
  disabled,
  ...props
}: SearchBarProps) {
  const textos = useTextos()
  return (
    <div
      data-slot="search-bar"
      data-disabled={disabled ? 'true' : undefined}
      className={cn(
        'state-layer flex h-14 items-center gap-4 rounded-full bg-surface-container-high px-4 text-on-surface-variant shadow-m3-1 focus-within:ring-2 focus-within:ring-primary data-[disabled=true]:opacity-(--md-disabled-content)',
        containerClassName
      )}
    >
      {leadingIcon ? (
        <span aria-hidden="true" className="flex shrink-0 items-center [&_svg]:size-6">
          {leadingIcon}
        </span>
      ) : null}
      <input
        type="search"
        disabled={disabled}
        className={cn(
          'h-full min-w-0 flex-1 bg-transparent text-m3-body-lg text-on-surface outline-hidden placeholder:text-on-surface-variant [&::-webkit-search-cancel-button]:appearance-none',
          className
        )}
        {...props}
      />
      {onClear && !disabled && !props.readOnly && hayValor(props.value, props.defaultValue) ? (
        <button
          type="button"
          data-slot="search-bar-clear"
          aria-label={clearLabel ?? textos.borrarBusqueda}
          onClick={(e) => {
            // El botón desaparece al vaciar el campo: sin esto el foco cae en `body`.
            e.currentTarget.parentElement?.querySelector('input')?.focus()
            onClear()
          }}
          className="state-layer flex size-10 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-hidden"
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      ) : null}
      {trailing ? <span className="flex shrink-0 items-center">{trailing}</span> : null}
    </div>
  )
}

export { SearchBar, type SearchBarProps }
