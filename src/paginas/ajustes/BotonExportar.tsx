import { Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/circular-progress'
import { toast } from '@/components/ui/sonner'
import { useExportarMisDatos } from '@/datos/mis-datos'
import { avisarFallo } from '@/paginas/comidas/formulario/fallos'

export function BotonExportar({ disabled }: { disabled?: boolean }) {
  const exportar = useExportarMisDatos()
  const bajar = () =>
    exportar.mutate(undefined, {
      onSuccess: () => toast('Se está descargando el archivo con tus datos.'),
      onError: (error) =>
        avisarFallo(error, 'No se pudieron exportar tus datos: no se descargó nada.', bajar),
    })
  return (
    <Button type="button" variant="tonal" onClick={bajar} disabled={disabled || exportar.isPending}>
      {exportar.isPending ? <Spinner /> : <Download aria-hidden="true" />}
      {exportar.isPending ? 'Juntando tus datos…' : 'Exportar mis datos'}
    </Button>
  )
}
