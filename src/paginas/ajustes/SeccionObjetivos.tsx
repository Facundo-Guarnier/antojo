import { Target } from 'lucide-react'
import { Link } from 'react-router-dom'
import { CardSeccion } from '@/components/card-seccion'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useObjetivoVigente } from '@/datos/objetivos'
import { diaDeHoy } from '@/lib/dia'
import { describirObjetivo, escribirFecha } from '@/paginas/ajustes/objetivos'
import { useOcultarNumeros } from '@/paginas/comidas/useOcultarNumeros'

export function SeccionObjetivos() {
  const { data, isError, fetchStatus, refetch } = useObjetivoVigente(diaDeHoy())
  const ocultarNumeros = useOcultarNumeros()
  const fallo = data === undefined && (isError || fetchStatus === 'paused')

  function resumen() {
    if (fallo) return 'No pudimos traer tus objetivos.'
    if (data === undefined) return <Skeleton className="h-5 w-3/4" />
    if (data === null) return 'Hoy no tenés ninguno cargado.'
    const desde = `Desde el ${escribirFecha(data.vigente_desde)}`
    return ocultarNumeros
      ? `${desde}. Los números están ocultos.`
      : `${desde}: ${describirObjetivo(data)}.`
  }

  return (
    <CardSeccion
      titulo="Objetivos"
      icono={<Target aria-hidden="true" />}
      descripcion="Son opcionales y los ponés vos. Antojo no calcula ni recomienda ninguno."
      acciones={
        fallo ? (
          <Button variant="tonal" onClick={() => void refetch()}>
            Reintentar
          </Button>
        ) : (
          <Button asChild variant="tonal">
            <Link to="/ajustes/objetivos">{data ? 'Cambiar objetivos' : 'Cargar objetivos'}</Link>
          </Button>
        )
      }
    >
      <div className="text-m3-body-md">{resumen()}</div>
    </CardSeccion>
  )
}
