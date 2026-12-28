import { Sparkles } from 'lucide-react'
import { Link } from 'react-router-dom'
import { CardSeccion } from '@/components/card-seccion'
import { TACTIL } from '@/components/eventos/tactil'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { nombreDelModelo, nombreDelProveedor } from '@/datos/ia'
import { estadoDeLaIA, useConfiguracionIA } from '@/paginas/ajustes/ia/configuracionDeIA'
import { falloDeConsulta } from '@/paginas/hoy/falloDeConsulta'

/** El resumen. Las claves y los modelos se cargan en su pantalla, que se descarga aparte. */
export function SeccionIA() {
  const consulta = useConfiguracionIA()
  const fallo = falloDeConsulta(consulta) !== null

  function resumen() {
    if (fallo) return 'No pudimos traer tu configuración.'
    if (!consulta.data) return <Skeleton className="h-5 w-3/4" />
    const estado = estadoDeLaIA(consulta.data)
    if (!estado.lista) return `Sin configurar. ${estado.falta}`
    const { modelo } = estado
    return `Usa ${nombreDelModelo(modelo)}, de ${nombreDelProveedor(modelo.proveedor)}.`
  }

  return (
    <CardSeccion
      titulo="IA para cargar comidas"
      icono={<Sparkles aria-hidden="true" />}
      descripcion="Es opcional: escribís qué comiste y la IA lo busca entre los alimentos. Usa una clave tuya."
      acciones={
        fallo ? (
          <Button
            variant="tonal"
            className={`relative ${TACTIL}`}
            onClick={() => void consulta.refetch()}
          >
            Reintentar
          </Button>
        ) : (
          <Button asChild variant="tonal" className={`relative ${TACTIL}`}>
            <Link to="/ajustes/ia">Claves y modelos</Link>
          </Button>
        )
      }
    >
      <div className="text-m3-body-md wrap-anywhere">{resumen()}</div>
    </CardSeccion>
  )
}
