import * as React from 'react'

import { cn } from '@/lib/utils'
import { useTextos } from '@/lib/textos'

/** Tamaños con nombre. `sm` = dentro de un botón o fila · `md` = junto a un texto · `lg` = bloque. */
const TAMANOS_PROGRESO = { sm: 16, md: 24, lg: 40 } as const
type TamanoProgreso = keyof typeof TAMANOS_PROGRESO

/**
 * `primary` = acento (default) · `current` = hereda `currentColor` (dentro de botones y filas, el
 * color lo manda el texto que lo rodea) · `variant` = `on-surface-variant` (carga secundaria).
 */
type TonoProgreso = 'primary' | 'current' | 'variant'

const RADIO = 18
const CIRCUNFERENCIA = 2 * Math.PI * RADIO

const colorArco: Record<TonoProgreso, string> = {
  primary: 'stroke-primary',
  current: 'stroke-current',
  variant: 'stroke-on-surface-variant',
}
const colorPista: Record<TonoProgreso, string> = {
  primary: 'stroke-secondary-container',
  current: 'stroke-current opacity-25',
  variant: 'stroke-on-surface-variant opacity-25',
}

type ArcoProps = Omit<React.ComponentProps<'svg'>, 'value'> & {
  value?: number
  indeterminate?: boolean
  size?: number | TamanoProgreso
  tone?: TonoProgreso
}

/** Dibujo compartido por `CircularProgress` (con rol) y `Spinner` (decorativo). */
function Arco({
  className,
  value = 0,
  indeterminate = false,
  size = 'lg',
  tone = 'primary',
  ...props
}: ArcoProps) {
  const lado = typeof size === 'number' ? size : TAMANOS_PROGRESO[size]
  const v = Math.min(100, Math.max(0, value))
  return (
    <svg
      width={lado}
      height={lado}
      viewBox="0 0 40 40"
      className={cn(
        'shrink-0',
        indeterminate && 'animate-m3-giro motion-reduce:animate-none',
        className
      )}
      {...props}
    >
      <circle cx="20" cy="20" r={RADIO} fill="none" strokeWidth="4" className={colorPista[tone]} />
      {indeterminate ? (
        // Arco que crece y se encoge (`m3-arco`). Con `prefers-reduced-motion` queda un arco fijo.
        <circle
          cx="20"
          cy="20"
          r={RADIO}
          fill="none"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={`72 ${CIRCUNFERENCIA}`}
          className={cn(
            'origin-center -rotate-90 animate-m3-arco motion-reduce:animate-none',
            colorArco[tone]
          )}
        />
      ) : (
        <circle
          cx="20"
          cy="20"
          r={RADIO}
          fill="none"
          strokeWidth="4"
          strokeLinecap="round"
          className={cn(
            'origin-center -rotate-90 transition-[stroke-dashoffset] duration-m3-medium ease-m3-standard',
            colorArco[tone]
          )}
          strokeDasharray={CIRCUNFERENCIA}
          strokeDashoffset={CIRCUNFERENCIA * (1 - v / 100)}
        />
      )}
    </svg>
  )
}

type CircularProgressProps = Omit<React.ComponentProps<'svg'>, 'value'> & {
  /** 0–100. Se ignora con `indeterminate`. */
  value?: number
  indeterminate?: boolean
  /** Lado: `sm` 16 · `md` 24 · `lg` 40 (default), o px a mano. */
  size?: number | TamanoProgreso
  /** Color por rol. Default `primary`. */
  tone?: TonoProgreso
}

/**
 * Indicador de progreso circular Material 3 (SVG simple). Rol `progressbar`.
 *
 * Determinado (`value`) o indeterminado (`indeterminate`: giro + arco que crece y se encoge).
 * Nombre accesible: `aria-label` o, si falta, `textos.cargando`.
 * Para el girito dentro de un botón o una fila, `Spinner`.
 */
function CircularProgress({
  value = 0,
  indeterminate = false,
  'aria-label': ariaLabel,
  ...props
}: CircularProgressProps) {
  const textos = useTextos()
  const v = Math.min(100, Math.max(0, value))
  return (
    <Arco
      data-slot="circular-progress"
      role="progressbar"
      aria-label={ariaLabel ?? textos.cargando}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={indeterminate ? undefined : v}
      value={value}
      indeterminate={indeterminate}
      {...props}
    />
  )
}

type SpinnerProps = Omit<React.ComponentProps<'svg'>, 'value' | 'role' | 'aria-label'> & {
  /** `sm` 16 (default) · `md` 24 · `lg` 40, o px a mano. */
  size?: number | TamanoProgreso
  /** Default `current`: toma el color del texto que lo rodea. */
  tone?: TonoProgreso
}

/**
 * Girito de «trabajando» para el interior de un botón, una fila o un texto que ya dice qué pasa
 * («Guardando…»). Es el mismo progreso indeterminado, pero **decorativo** (`aria-hidden`, sin rol):
 * el nombre accesible lo da el botón o el texto vecino. Si el indicador está solo, sin texto al
 * lado, usar `CircularProgress`.
 */
function Spinner({ size = 'sm', tone = 'current', ...props }: SpinnerProps) {
  return (
    <Arco data-slot="spinner" indeterminate size={size} tone={tone} aria-hidden="true" {...props} />
  )
}

export {
  CircularProgress,
  Spinner,
  type CircularProgressProps,
  type SpinnerProps,
  type TamanoProgreso,
  type TonoProgreso,
}
