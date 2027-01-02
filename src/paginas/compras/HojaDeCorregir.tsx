import { useState, type FormEvent } from 'react'
import { Campo } from '@/components/campo'
import { Button } from '@/components/ui/button'
import type { ItemDeLista } from '@/datos/lista'
import { cantidadDelPlan } from '@/paginas/compras/cantidades'
import { Hoja } from '@/paginas/hoy/Hoja'

interface Props {
  item: ItemDeLista
  origen: HTMLElement | null
  onCorregir: (item: ItemDeLista, cantidad: string | null) => void
}

/** Cuánto comprar, escrito como le sirva a la persona. Vacía, vuelve a la que sale del plan. */
export function HojaDeCorregir({ item, origen, onCorregir }: Props) {
  const [abierta, setAbierta] = useState(true)
  const inicial = item.cantidad ?? ''
  const [cantidad, setCantidad] = useState(inicial)
  const delPlan = cantidadDelPlan(item)

  function guardar(nueva: string | null) {
    if (nueva !== item.cantidad) onCorregir(item, nueva)
    setAbierta(false)
  }

  function enviar(evento: FormEvent) {
    evento.preventDefault()
    guardar(cantidad.trim() || null)
  }

  return (
    <Hoja
      abierta={abierta}
      onCerrar={() => setAbierta(false)}
      hayCambios={() => cantidad !== inicial}
      titulo={`Cuánto comprar de «${item.nombre}»`}
      origen={origen}
    >
      <form onSubmit={enviar} className="flex flex-1 flex-col gap-4">
        <Campo
          etiqueta="Cantidad"
          size="lg"
          value={cantidad}
          maxLength={60}
          autoComplete="off"
          enterKeyHint="done"
          apoyo={
            delPlan
              ? `Según lo planeado: ${delPlan}. Se conserva la tuya al actualizar.`
              : 'Por ejemplo: 2 paquetes.'
          }
          onChange={(e) => setCantidad(e.target.value)}
        />
        <div className="mt-auto flex flex-wrap justify-end gap-2">
          {delPlan && item.cantidad ? (
            <Button type="button" variant="text" size="lg" onClick={() => guardar(null)}>
              Usar la del plan
            </Button>
          ) : null}
          <Button type="submit" size="lg">
            Guardar
          </Button>
        </div>
      </form>
    </Hoja>
  )
}
