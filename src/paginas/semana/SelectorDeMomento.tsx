import { useId } from 'react'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { MOMENTOS, type Momento } from '@/datos/registros'
import { ETIQUETA_DEL_MOMENTO } from '@/paginas/comidas/momentos'
import { leerMomento } from '@/paginas/hoy/cuando'

interface Props {
  momento: Momento
  onMomento: (momento: Momento) => void
}

export function SelectorDeMomento({ momento, onMomento }: Props) {
  const id = useId()
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>Momento</Label>
      <Select
        value={momento}
        onValueChange={(texto) => {
          const elegido = leerMomento(texto)
          if (elegido) onMomento(elegido)
        }}
      >
        <SelectTrigger id={id} className="h-12">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {MOMENTOS.map((m) => (
            <SelectItem key={m} value={m}>
              {ETIQUETA_DEL_MOMENTO[m]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
