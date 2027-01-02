import { ChevronDown } from 'lucide-react'
import { useState, type ReactNode } from 'react'

interface Props {
  titulo: string
  abiertoAlPrincipio?: boolean
  children: ReactNode
}

export function Desplegable({ titulo, abiertoAlPrincipio = false, children }: Props) {
  const [abierto, setAbierto] = useState(abiertoAlPrincipio)
  return (
    <details
      className="group/desplegable min-w-0"
      open={abierto}
      onToggle={(e) => setAbierto(e.currentTarget.open)}
    >
      <summary className="state-layer flex min-h-12 cursor-pointer list-none items-center gap-2 rounded-md px-1 text-m3-title-sm text-on-surface-variant focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-hidden [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">{titulo}</span>
        <ChevronDown
          aria-hidden="true"
          className="size-5 shrink-0 transition-transform duration-m3-short ease-m3-standard group-open/desplegable:rotate-180"
        />
      </summary>
      {children}
    </details>
  )
}
