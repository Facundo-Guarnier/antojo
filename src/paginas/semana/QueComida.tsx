import { useState, type FormEvent } from 'react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/circular-progress'
import { Tabs, TabsBar, TabsContent } from '@/components/ui/tabs'
import type { Comida } from '@/datos/comidas'
import type { Momento, Tamano } from '@/datos/registros'
import type { Tanda } from '@/datos/tandas'
import { useOcultarNumeros } from '@/paginas/comidas/useOcultarNumeros'
import { leerEstimacion, type Estimacion } from '@/paginas/hoy/estimacion'
import { CamposAOjo } from '@/paginas/semana/CamposAOjo'
import { ElegirHabitual } from '@/paginas/semana/ElegirHabitual'
import { ElegirReceta } from '@/paginas/semana/ElegirReceta'

const PESTANAS = [
  { value: 'habituales', label: 'Habituales' },
  { value: 'recetas', label: 'Recetas' },
  { value: 'a-ojo', label: 'A ojo' },
]
export type PestanaDeQueComida = 'habituales' | 'recetas' | 'a-ojo'
/** La clave de `guardando` cuando es la escrita a ojo. */
export const A_OJO = 'a-ojo'

interface Props {
  momento: Momento
  guardando: string | null
  error: string | null
  onSinError: () => void
  estimacion: Estimacion
  onEstimacion: (estimacion: Estimacion) => void
  /** El id de la habitual, la receta o la tanda planeada ahora, si se está cambiando. */
  actual?: string | null
  /** Cuántas porciones de una receta o de una sobra, como se escribieron. */
  textoDePorciones: string
  onTextoDePorciones: (texto: string) => void
  /** Las que tiene la planeada, si se está cambiando. */
  porciones?: number
  arranca?: PestanaDeQueComida
  accion: { quieta: string; ocupada: string }
  onHabitual: (comida: Comida) => void
  onReceta: (receta: Comida, porciones: number) => void
  onSobra: (tanda: Tanda, porciones: number) => void
  /** Deja la misma receta o sobra con otras porciones. */
  onGuardarPorciones?: (porciones: number) => void
  onAOjo: (leida: { nombre: string; tamano: Tamano | null; kcal: number | null }) => void
}

/** Una habitual con un toque, porciones de una receta o de una sobra, o escrita a ojo. */
export function QueComida({
  momento,
  guardando,
  error,
  onSinError,
  estimacion,
  onEstimacion,
  actual,
  textoDePorciones,
  onTextoDePorciones,
  porciones,
  arranca = 'habituales',
  accion,
  onHabitual,
  onReceta,
  onSobra,
  onGuardarPorciones,
  onAOjo,
}: Props) {
  const ocultarNumeros = useOcultarNumeros()
  const [pestana, setPestana] = useState<string>(arranca)
  const [mostrarErrores, setMostrarErrores] = useState(false)

  function enviar(evento: FormEvent) {
    evento.preventDefault()
    setMostrarErrores(true)
    const leida = leerEstimacion(estimacion)
    if (leida) onAOjo(leida)
  }

  // Pegado abajo: la opción que se tocó puede estar lejos del principio y del final de la lista.
  const avisoPegado = error ? (
    <Alert className="sticky bottom-0 z-10">
      <AlertDescription>{error}</AlertDescription>
    </Alert>
  ) : null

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
        {avisoPegado}
      </TabsContent>
      <TabsContent value="recetas" className="flex flex-col gap-4">
        <ElegirReceta
          momento={momento}
          guardando={guardando}
          texto={textoDePorciones}
          onTexto={onTextoDePorciones}
          porciones={porciones}
          actual={actual}
          onReceta={onReceta}
          onSobra={onSobra}
          onGuardar={onGuardarPorciones}
          onAOjo={() => setPestana('a-ojo')}
        />
        {avisoPegado}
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
