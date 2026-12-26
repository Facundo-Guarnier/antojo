import { Database } from 'lucide-react'
import { useState } from 'react'
import { CardSeccion } from '@/components/card-seccion'
import { Button } from '@/components/ui/button'
import { BotonExportar } from '@/paginas/ajustes/BotonExportar'
import { DialogoBorrarTodo } from '@/paginas/ajustes/DialogoBorrarTodo'

export function SeccionDatos() {
  const [borrando, setBorrando] = useState(false)
  return (
    <CardSeccion
      titulo="Tus datos"
      icono={<Database aria-hidden="true" />}
      descripcion="Exportar baja un archivo JSON con todo lo que cargaste. No va cifrado y tiene datos íntimos: guardalo en un lugar tuyo."
      acciones={
        <>
          <Button variant="text" className="text-error" onClick={() => setBorrando(true)}>
            Borrar todo
          </Button>
          <BotonExportar />
        </>
      }
    >
      <DialogoBorrarTodo abierto={borrando} onCerrar={() => setBorrando(false)} />
    </CardSeccion>
  )
}
