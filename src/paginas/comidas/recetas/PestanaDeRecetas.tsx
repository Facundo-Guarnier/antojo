import { useRef, useState } from 'react'
import type { Comida } from '@/datos/comidas'
import { useTandas, type Tanda } from '@/datos/tandas'
import { diaDeHoy } from '@/lib/dia'
import { ConsultaDeTandas } from '@/paginas/cocina/ConsultaDeTandas'
import { EnLaHeladera } from '@/paginas/cocina/EnLaHeladera'
import { HojaDeAjustarTanda } from '@/paginas/cocina/HojaDeAjustarTanda'
import { HojaDeCocinar } from '@/paginas/cocina/HojaDeCocinar'
import { HojaDeComerSobra } from '@/paginas/cocina/HojaDeComerSobra'
import { HojaDePlanearSobra } from '@/paginas/cocina/HojaDePlanearSobra'
import { useAccionesDeTanda } from '@/paginas/cocina/useAccionesDeTanda'
import { ListaDeComidas } from '@/paginas/comidas/habituales/ListaDeComidas'
import { cerrarAvisos } from '@/paginas/hoy/avisos'
import { useAccionesDeRegistro } from '@/paginas/hoy/useAccionesDeRegistro'
import { useAhora } from '@/paginas/hoy/useAhora'
import { useRescateDelFoco } from '@/paginas/hoy/useRescateDelFoco'
import { ID_DE_LA_ZONA } from '@/paginas/hoy/volverElFoco'

type HojaAbierta = { origen: HTMLElement | null } & (
  { tipo: 'cocinar'; receta: Comida } | { tipo: 'comer' | 'planear' | 'ajustar'; tanda: Tanda }
)

/** Lo que hay cocinado y, debajo, las recetas. */
export function PestanaDeRecetas() {
  const hoy = diaDeHoy(undefined, useAhora())
  const tandas = useTandas()
  const { avisarRegistrado } = useAccionesDeRegistro(hoy)
  const { dialogo, ocupadas, comerUna, borrar } = useAccionesDeTanda(avisarRegistrado)
  const zona = useRef<HTMLDivElement>(null)
  // Una sobra que se termina desaparece con el foco adentro.
  const alEnfocar = useRescateDelFoco(tandas.data, () => zona.current)
  // Cada apertura lleva otra `key`: la hoja se cierra sola y la siguiente arranca de cero.
  const [hoja, setHoja] = useState<{ vez: number; abierta: HojaAbierta | null }>({
    vez: 0,
    abierta: null,
  })
  const abrir = (abierta: HojaAbierta) => {
    cerrarAvisos()
    setHoja(({ vez }) => ({ vez: vez + 1, abierta }))
  }

  return (
    <>
      <div
        ref={zona}
        // El mismo de Hoy y Semana: es el que busca `Hoja` cuando el botón que la abrió ya no está.
        id={ID_DE_LA_ZONA}
        role="group"
        aria-label="Lo cocinado y las recetas"
        tabIndex={-1}
        className="flex flex-col gap-6 focus-visible:outline-hidden"
        onFocus={alEnfocar}
      >
        <ConsultaDeTandas destino={() => zona.current}>
          {(todas) => (
            <EnLaHeladera
              tandas={todas}
              hoy={hoy}
              ocupadas={ocupadas}
              onComerUna={(tanda) => void comerUna(tanda)}
              onComer={(tanda, origen) => abrir({ tipo: 'comer', tanda, origen })}
              onPlanear={(tanda, origen) => abrir({ tipo: 'planear', tanda, origen })}
              onAjustar={(tanda, origen) => abrir({ tipo: 'ajustar', tanda, origen })}
              onBorrar={(tanda) => void borrar(tanda)}
            />
          )}
        </ConsultaDeTandas>
        <ListaDeComidas
          tipo="recetas"
          onCocinar={(receta, origen) => abrir({ tipo: 'cocinar', receta, origen })}
        />
      </div>
      {hoja.abierta ? (
        <Formulario key={hoja.vez} hoja={hoja.abierta} onRegistrado={avisarRegistrado} />
      ) : null}
      {dialogo}
    </>
  )
}

function Formulario({
  hoja,
  onRegistrado,
}: {
  hoja: HojaAbierta
  onRegistrado: ReturnType<typeof useAccionesDeRegistro>['avisarRegistrado']
}) {
  const { origen } = hoja
  switch (hoja.tipo) {
    case 'cocinar':
      return <HojaDeCocinar receta={hoja.receta} origen={origen} />
    case 'comer':
      return <HojaDeComerSobra tanda={hoja.tanda} origen={origen} onRegistrado={onRegistrado} />
    case 'planear':
      return <HojaDePlanearSobra tanda={hoja.tanda} origen={origen} />
    case 'ajustar':
      return <HojaDeAjustarTanda tanda={hoja.tanda} origen={origen} />
  }
}
