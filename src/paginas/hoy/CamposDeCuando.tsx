import { useId } from 'react'
import { Campo } from '@/components/campo'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { MOMENTOS, type Momento } from '@/datos/registros'
import { leerMomento } from '@/paginas/hoy/cuando'
import { ETIQUETA_DEL_MOMENTO } from '@/paginas/comidas/momentos'

interface Props {
  momento: Momento
  hora: string
  error?: string
  onMomento: (momento: Momento) => void
  onHora: (hora: string) => void
}

/** En qué momento y a qué hora se comió. */
export function CamposDeCuando({ momento, hora, error, onMomento, onHora }: Props) {
  const id = useId()
  return (
    <div className="grid grid-cols-2 items-start gap-3">
      <div className="grid min-w-0 gap-1.5">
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
      <Campo
        etiqueta="Hora"
        containerClassName="min-w-0 grid-cols-1"
        className="h-12 px-2"
        type="time"
        value={hora}
        error={error}
        onChange={(e) => onHora(e.target.value)}
      />
    </div>
  )
}
