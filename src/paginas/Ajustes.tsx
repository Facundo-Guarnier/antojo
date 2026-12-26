import { Palette } from 'lucide-react'
import { CardSeccion } from '@/components/card-seccion'
import { SelectorTema } from '@/components/selector-tema'
import { PaginaAntojo } from '@/components/shell/PaginaAntojo'

export default function Ajustes() {
  return (
    <PaginaAntojo title="Ajustes" ancho="lectura">
      <div className="flex flex-col gap-4">
        <CardSeccion
          titulo="Apariencia"
          icono={<Palette aria-hidden="true" />}
          descripcion="Modo claro u oscuro y color de la app. Se guarda en este dispositivo."
          extra={<SelectorTema />}
        />
      </div>
    </PaginaAntojo>
  )
}
