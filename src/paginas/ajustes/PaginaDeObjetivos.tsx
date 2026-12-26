import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CardSeccion } from '@/components/card-seccion'
import { PaginaAntojo } from '@/components/shell/PaginaAntojo'
import { Button } from '@/components/ui/button'
import { objetivoVigente, useObjetivos } from '@/datos/objetivos'
import { PARA_EDITAR, useAlDia } from '@/datos/paraEditar'
import { diaDeHoy } from '@/lib/dia'
import { FormularioDeObjetivos } from '@/paginas/ajustes/FormularioDeObjetivos'
import { ListaDeObjetivos } from '@/paginas/ajustes/ListaDeObjetivos'
import { Carga } from '@/paginas/comidas/Carga'
import { useOcultarNumeros } from '@/paginas/comidas/useOcultarNumeros'

const VOLVER = { a: '/ajustes', etiqueta: 'Volver a Ajustes' }

/** Al tocar «Mostrar solo acá» ese botón se va. */
const recibirElFoco = (formulario: HTMLElement | null) => formulario?.focus()

export default function PaginaDeObjetivos() {
  const [parametros] = useSearchParams()
  const desde = parametros.get('desde')
  const ocultar = useOcultarNumeros()
  const [mostrar, setMostrar] = useState(false)
  const ocultarNumeros = ocultar && !mostrar
  return (
    <PaginaAntojo title="Objetivos" tituloDeLaPestana="Objetivos" ancho="lectura" volver={VOLVER}>
      <Carga
        consulta={useAlDia(useObjetivos(PARA_EDITAR))}
        siFalla="No pudimos traer tus objetivos"
      >
        {(objetivos) => {
          const vigente = objetivoVigente(objetivos, diaDeHoy())
          const corregidos = objetivos.find((o) => o.vigente_desde === desde) ?? null
          return (
            <div className="flex flex-col gap-8">
              <div className="flex flex-col gap-4">
                <p className="text-m3-body-md text-on-surface-variant">
                  Todos son opcionales. Antojo no los calcula ni los recomienda: son una referencia
                  tuya. Si dejás todo vacío, desde esa fecha no hay objetivos.
                </p>
                {ocultarNumeros ? (
                  // El formulario arranca con los números de los que valen.
                  <CardSeccion
                    titulo="Cargar o corregir"
                    descripcion="Elegiste ocultar los números en Ajustes, y para cargar objetivos hay que verlos."
                    acciones={
                      <Button variant="tonal" onClick={() => setMostrar(true)}>
                        Mostrar solo acá
                      </Button>
                    }
                  />
                ) : (
                  <div
                    ref={mostrar ? recibirElFoco : undefined}
                    role="group"
                    aria-label="Tus objetivos"
                    tabIndex={-1}
                    className="focus-visible:outline-hidden"
                  >
                    <FormularioDeObjetivos
                      key={corregidos?.id ?? 'nuevos'}
                      corregidos={corregidos}
                      vigente={vigente}
                      todos={objetivos}
                    />
                  </div>
                )}
              </div>
              {objetivos.length > 0 ? (
                <ListaDeObjetivos
                  objetivos={objetivos}
                  vigente={vigente}
                  ocultarNumeros={ocultarNumeros}
                />
              ) : null}
            </div>
          )
        }}
      </Carga>
    </PaginaAntojo>
  )
}
