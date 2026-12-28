import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useAlimentos } from '@/datos/alimentos'
import { estadoDeLaIA, useConfiguracionIA } from '@/paginas/ajustes/ia/configuracionDeIA'
import { Consulta } from '@/paginas/hoy/Consulta'
import { FormularioDeTexto } from '@/paginas/hoy/escribir/FormularioDeTexto'
import { LoEntendido } from '@/paginas/hoy/escribir/LoEntendido'
import type { CargaEscrita } from '@/paginas/hoy/escribir/useCargaEscrita'
import { juntarConsultas } from '@/paginas/hoy/falloDeConsulta'

interface Props {
  carga: CargaEscrita
  ocultarNumeros: boolean
  onIrAAjustes: () => void
  /** El total, el nombre y el botón de registrar. */
  children: ReactNode
  onRegistrar: () => void
}

/** La pestaña «Escribir»: el texto y, después, lo que se entendió para corregirlo antes de registrar. */
export function CargaPorTexto({
  carga,
  ocultarNumeros,
  onIrAAjustes,
  children,
  onRegistrar,
}: Props) {
  // Los alimentos también: de ahí salen los nombres, las porciones y los valores.
  const consulta = juntarConsultas(useConfiguracionIA(), useAlimentos())

  // Ya no hace falta la IA: que un cambio en la configuración no esconda lo que se está corrigiendo.
  if (carga.revisando) {
    return (
      <LoEntendido carga={carga} ocultarNumeros={ocultarNumeros} onRegistrar={onRegistrar}>
        {children}
      </LoEntendido>
    )
  }
  return (
    <Consulta
      consulta={consulta}
      siFalla="No pudimos preparar la carga por texto"
      cargando={<Skeleton className="h-32 w-full" />}
    >
      {([configuracion, alimentos]) => {
        const estado = estadoDeLaIA(configuracion)
        if (!estado.lista) {
          return (
            <div className="flex flex-col items-start gap-3">
              <p className="text-m3-body-md">
                Escribís qué comiste y una IA lo busca entre los alimentos. {estado.falta}
              </p>
              <Button type="button" variant="tonal" size="lg" onClick={onIrAAjustes}>
                Configurar en Ajustes
              </Button>
            </div>
          )
        }
        return (
          <FormularioDeTexto
            carga={carga}
            modelo={estado.modelo}
            alimentos={alimentos}
            onIrAAjustes={onIrAAjustes}
          />
        )
      }}
    </Consulta>
  )
}
