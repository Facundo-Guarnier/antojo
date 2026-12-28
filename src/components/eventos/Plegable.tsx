import { ChevronDown } from 'lucide-react'
import type { ReactNode } from 'react'

/** Un título que muestra lo que tiene adentro al tocarlo. Nace cerrado. */
export function Plegable({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <details className="group/plegable min-w-0">
      <summary className="state-layer flex min-h-12 cursor-pointer list-none items-center gap-2 rounded-md px-2 text-m3-label-lg text-on-surface-variant focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-hidden [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">{titulo}</span>
        <ChevronDown
          aria-hidden="true"
          className="size-5 shrink-0 transition-transform duration-m3-short ease-m3-standard group-open/plegable:rotate-180"
        />
      </summary>
      <div className="px-2 pt-2 pb-1">{children}</div>
    </details>
  )
}
