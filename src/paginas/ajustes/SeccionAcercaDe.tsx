import { Info } from 'lucide-react'
import { CardSeccion } from '@/components/card-seccion'
import { MARCA, VERSION } from '@/lib/marca'
import { URL_DE_FOODDATA } from '@/paginas/comidas/alimentos/fuentes'

export function SeccionAcercaDe() {
  return (
    <CardSeccion
      titulo="Acerca de"
      icono={<Info aria-hidden="true" />}
      extra={
        <span className="text-m3-body-md text-on-surface-variant">
          {MARCA.nombre} v{VERSION}
        </span>
      }
      descripcion={
        <>
          <p>
            Casi todos los valores del catálogo salen de USDA FoodData Central, de dominio público
            (CC0 1.0). Los demás, de etiquetas que publican las marcas.
          </p>
          <p className="mt-2">
            <span lang="en">
              U.S. Department of Agriculture, Agricultural Research Service. FoodData Central.
            </span>{' '}
            <a
              href={URL_DE_FOODDATA}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary underline underline-offset-4"
            >
              fdc.nal.usda.gov
            </a>
          </p>
        </>
      }
    />
  )
}
