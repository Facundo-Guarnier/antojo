import { Palette } from 'lucide-react'
import { CardSeccion } from '@/components/card-seccion'
import { SelectorTema } from '@/components/selector-tema'
import { PaginaAntojo } from '@/components/shell/PaginaAntojo'
import { SeccionAcercaDe } from '@/paginas/ajustes/SeccionAcercaDe'
import { SeccionCuenta } from '@/paginas/ajustes/SeccionCuenta'
import { SeccionDatos } from '@/paginas/ajustes/SeccionDatos'
import { SeccionIA } from '@/paginas/ajustes/SeccionIA'
import { SeccionNumeros } from '@/paginas/ajustes/SeccionNumeros'
import { SeccionObjetivos } from '@/paginas/ajustes/SeccionObjetivos'
import { SeccionPrivacidad } from '@/paginas/ajustes/SeccionPrivacidad'

export default function Ajustes() {
  return (
    <PaginaAntojo title="Ajustes" tituloDeLaPestana="Ajustes" ancho="lectura">
      <div className="flex flex-col gap-4">
        <SeccionObjetivos />
        <SeccionNumeros />
        <SeccionIA />
        <CardSeccion
          titulo="Apariencia"
          icono={<Palette aria-hidden="true" />}
          descripcion="Modo claro u oscuro y color de la app. Se guarda en este dispositivo."
          extra={<SelectorTema />}
        />
        <SeccionCuenta />
        <SeccionPrivacidad />
        <SeccionDatos />
        <SeccionAcercaDe />
      </div>
    </PaginaAntojo>
  )
}
