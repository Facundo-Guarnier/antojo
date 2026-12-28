import { useState, type FormEvent } from 'react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/circular-progress'
import { Tabs, TabsBar, TabsContent } from '@/components/ui/tabs'
import type { Comida } from '@/datos/comidas'
import type { Momento, Tamano } from '@/datos/registros'
import { useOcultarNumeros } from '@/paginas/comidas/useOcultarNumeros'
import { leerEstimacion, type Estimacion } from '@/paginas/hoy/estimacion'
import { CamposAOjo } from '@/paginas/semana/CamposAOjo'
import { ElegirHabitual } from '@/paginas/semana/ElegirHabitual'

const PESTANAS = [
  { value: 'habituales', label: 'Habituales' },
  { value: 'a-ojo', label: 'A ojo' },
]
/** La clave de `guardando` cuando es la escrita a ojo. */
export const A_OJO = 'a-ojo'

interface Props {
  momento: Momento
  guardando: string | null
  error: string | null
  onSinError: () => void
  estimacion: Estimacion
  onEstimacion: (estimacion: Estimacion) => void
  /** La habitual planeada ahora, si se está cambiando. */
  actual?: string | null
  arrancaAOjo?: boolean
  accion: { quieta: string; ocupada: string }
  onHabitual: (comida: Comida) => void
  onAOjo: (leida: { nombre: string; tamano: Tamano | null; kcal: number | null }) => void
}

/** Una habitual con un toque, o escrita a ojo. */
export function QueComida({
  momento,
  guardando,
  error,
  onSinError,
  estimacion,
  onEstimacion,
  actual,
  arrancaAOjo = false,
  accion,
  onHabitual,
  onAOjo,
}: Props) {
  const ocultarNumeros = useOcultarNumeros()
  const [pestana, setPestana] = useState(arrancaAOjo ? 'a-ojo' : 'habituales')
  const [mostrarErrores, setMostrarErrores] = useState(false)

  function enviar(evento: FormEvent) {
    evento.preventDefault()
    setMostrarErrores(true)
    const leida = leerEstimacion(estimacion)
    if (leida) onAOjo(leida)
  }

  return (
    <Tabs
      value={pestana}
      onValueChange={(p) => {
        setPestana(p)
        setMostrarErrores(false)
        onSinError()
      }}
    >
      <TabsBar tabs={PESTANAS} />
      <TabsContent value="habituales" className="flex flex-col gap-4">
        <ElegirHabitual
          momento={momento}
          guardando={guardando}
          actual={actual}
          onHabitual={onHabitual}
          onAOjo={() => setPestana('a-ojo')}
        />
        {error ? (
          // Pegado abajo: la opción que se tocó puede estar lejos del principio y del final de la lista.
          <Alert className="sticky bottom-0 z-10">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
      </TabsContent>
      <TabsContent value="a-ojo">
        <form noValidate className="flex flex-col gap-4" onSubmit={enviar}>
          <CamposAOjo
            valor={estimacion}
            onCambio={onEstimacion}
            mostrarErrores={mostrarErrores}
            ocultarNumeros={ocultarNumeros}
          />
          {error ? (
            <Alert>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
          <Button type="submit" size="lg" className="self-end" disabled={guardando !== null}>
            {guardando === A_OJO ? <Spinner /> : null}
            {guardando === A_OJO ? accion.ocupada : accion.quieta}
          </Button>
        </form>
      </TabsContent>
    </Tabs>
  )
}
