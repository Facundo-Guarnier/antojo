import * as React from 'react'
import * as TabsPrimitive from '@radix-ui/react-tabs'

import { cn } from '@/lib/utils'

type TabsVariant = 'primary' | 'secondary'

const TabsVariantContext = React.createContext<TabsVariant>('primary')

const Tabs = TabsPrimitive.Root

/**
 * Tabs Material 3. `primary` (default): 48 px de alto, indicador inferior de 3 px `primary` con
 * esquinas superiores redondeadas. `secondary`: indicador de 2 px sin color (`on-surface`).
 * Roles y `data-state` de Radix intactos.
 */
function TabsList({
  className,
  variant = 'primary',
  ...props
}: React.ComponentProps<typeof TabsPrimitive.List> & { variant?: TabsVariant }) {
  return (
    <TabsVariantContext.Provider value={variant}>
      <TabsPrimitive.List
        data-slot="tabs-list"
        data-variant={variant}
        className={cn(
          'inline-flex h-12 items-center justify-center border-b border-outline-variant text-on-surface-variant',
          className
        )}
        {...props}
      />
    </TabsVariantContext.Provider>
  )
}

/**
 * Foco sin anillo para el clic con el mouse. Radix llama a `focus()` en el `mousedown` (por Safari,
 * que no enfoca botones al hacer clic); un foco por script hereda `:focus-visible` si la interacción
 * anterior fue de teclado, y la pestaña quedaba con el anillo después de un clic. Enfocarla antes con
 * `focusVisible: false` deja ese `focus()` sin efecto. Un navegador que no conoce la opción la ignora y
 * se comporta como antes. Mismas condiciones que Radix: botón principal, sin Ctrl, no deshabilitada.
 */
const FOCO_SIN_ANILLO: FocusOptions & { focusVisible?: boolean } = { focusVisible: false }

function TabsTrigger({
  className,
  onMouseDown,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  const variant = React.useContext(TabsVariantContext)
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      onMouseDown={(event) => {
        onMouseDown?.(event)
        if (
          !event.defaultPrevented &&
          !props.disabled &&
          event.button === 0 &&
          event.ctrlKey === false
        ) {
          event.currentTarget.focus(FOCO_SIN_ANILLO)
        }
      }}
      className={cn(
        'state-layer relative inline-flex h-full min-w-10 items-center justify-center whitespace-nowrap px-4 text-m3-title-sm text-on-surface-variant transition-colors duration-m3-short ease-m3-standard focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary disabled:pointer-events-none disabled:opacity-(--md-disabled-content)',
        'after:absolute after:inset-x-0 after:bottom-0 after:scale-x-0 after:bg-transparent after:transition-transform after:duration-m3-short after:ease-m3-standard data-[state=active]:after:scale-x-100',
        variant === 'primary'
          ? 'after:mx-2 after:h-[3px] after:rounded-t-full data-[state=active]:text-primary data-[state=active]:after:bg-primary'
          : 'after:h-0.5 data-[state=active]:text-on-surface data-[state=active]:after:bg-on-surface',
        className
      )}
      {...props}
    />
  )
}

function TabsContent({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn(
        'mt-3 ring-offset-surface sm:mt-4 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
        className
      )}
      {...props}
    />
  )
}

/** Una pestaña declarada como dato: `value` la une con su `TabsContent`. */
interface TabItem {
  value: string
  label: string
  icon?: React.ComponentType<{ className?: string }>
  /** Solo si el nombre accesible debe diferir de la etiqueta visible. */
  ariaLabel?: string
  disabled?: boolean
}

interface TabsBarProps {
  tabs: readonly TabItem[]
  variant?: TabsVariant
  /**
   * `fixed`: las pestañas se reparten el ancho (pocas, caben siempre).
   * `scrollable`: cada una mide lo suyo y la fila desplaza en horizontal si no entran.
   */
  mode?: 'fixed' | 'scrollable'
  className?: string
}

/**
 * Trae la pestaña activa a la vista con scroll SOLO horizontal del contenedor. Nunca usa
 * `scrollIntoView`: también mueve la página en vertical y deshace el encuadre de pantallas con
 * composer fijo (chat en celular apaisado). Se repite cada vez que Radix cambia `data-state`.
 */
function useActiveTabVisible(ref: React.RefObject<HTMLDivElement | null>, activo: boolean) {
  React.useEffect(() => {
    const contenedor = ref.current
    if (!activo || !contenedor) return
    const traer = () => {
      const pestana = contenedor.querySelector<HTMLElement>('[role="tab"][data-state="active"]')
      if (!pestana) return
      const t = pestana.getBoundingClientRect()
      const c = contenedor.getBoundingClientRect()
      const delta = t.left < c.left ? t.left - c.left : t.right > c.right ? t.right - c.right : 0
      if (delta !== 0) contenedor.scrollBy?.({ left: delta })
    }
    traer()
    if (typeof MutationObserver === 'undefined') return
    const observador = new MutationObserver(traer)
    observador.observe(contenedor, {
      attributes: true,
      attributeFilter: ['data-state'],
      subtree: true,
    })
    return () => observador.disconnect()
  }, [ref, activo])
}

/**
 * Barra de pestañas declarativa: lista + triggers desde un arreglo de datos, para que toda pantalla
 * tenga la misma altura, tipografía, indicador y comportamiento. Va dentro de `<Tabs>`.
 * Con algún ícono, el ícono va arriba de la etiqueta en móvil (64 px) y en fila desde `sm` (48 px).
 */
function TabsBar({ tabs, variant = 'primary', mode = 'fixed', className }: TabsBarProps) {
  const contenedorRef = React.useRef<HTMLDivElement>(null)
  const desplazable = mode === 'scrollable'
  // En modo fijo todas entran: no hay nada que traer a la vista ni observador que sostener.
  useActiveTabVisible(contenedorRef, desplazable)
  const conIconos = tabs.some((tab) => tab.icon)
  return (
    <div
      ref={contenedorRef}
      data-slot="tabs-bar"
      data-mode={mode}
      className={cn(desplazable && 'overflow-x-auto md:overflow-visible', className)}
    >
      <TabsList
        variant={variant}
        className={cn(
          desplazable ? 'w-max min-w-full justify-start md:justify-center' : 'w-full',
          conIconos && 'h-16 sm:h-12'
        )}
      >
        {tabs.map(({ value, label, icon: Icono, ariaLabel, disabled }) => (
          <TabsTrigger
            key={value}
            value={value}
            aria-label={ariaLabel}
            disabled={disabled}
            className={cn(
              'focus-visible:ring-inset',
              desplazable ? 'min-w-17 shrink-0 grow px-2 sm:px-4 md:grow-0' : 'flex-1',
              Icono && 'flex-col gap-0.5 text-m3-label-md sm:flex-row sm:gap-2 sm:text-m3-title-sm'
            )}
          >
            {Icono ? <Icono className="size-5 shrink-0" aria-hidden="true" /> : null}
            <span>{label}</span>
          </TabsTrigger>
        ))}
      </TabsList>
    </div>
  )
}

export { Tabs, TabsList, TabsTrigger, TabsContent, TabsBar }
export type { TabItem, TabsBarProps, TabsVariant }
