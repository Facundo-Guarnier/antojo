import { CalendarDays, CopyPlus } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { EstadoVacio } from '@/components/estado-vacio'
import { PaginaAntojo } from '@/components/shell/PaginaAntojo'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/circular-progress'
import { Skeleton } from '@/components/ui/skeleton'
import type { Comida } from '@/datos/comidas'
import { useEventos } from '@/datos/eventos'
import { useObjetivos } from '@/datos/objetivos'
import { usePlan, type Planeada } from '@/datos/plan'
import { usePreferencias } from '@/datos/preferencias'
import { diaDeHoy, sumarDias } from '@/lib/dia'
import { diasDeLaSemana, lunesDe } from '@/lib/semana'
import { HojaDeCocinar } from '@/paginas/cocina/HojaDeCocinar'
import { cerrarAvisos } from '@/paginas/hoy/avisos'
import { Consulta } from '@/paginas/hoy/Consulta'
import { recetaPorCocinar } from '@/paginas/hoy/planeadas'
import { useAhora } from '@/paginas/hoy/useAhora'
import { useFalloConReintento } from '@/paginas/hoy/useFalloConReintento'
import { AvisoDeFallo } from '@/paginas/semana/AvisoDeFallo'
import { DiasDeLaSemana, GRILLA } from '@/paginas/semana/DiasDeLaSemana'
import { HojaDeCambiar } from '@/paginas/semana/HojaDeCambiar'
import { HojaDeCopiar } from '@/paginas/semana/HojaDeCopiar'
import { HojaDeMover } from '@/paginas/semana/HojaDeMover'
import { HojaDePlanear } from '@/paginas/semana/HojaDePlanear'
import { NavegacionDeSemanas } from '@/paginas/semana/NavegacionDeSemanas'
import { leerSemana, tituloDeLaSemana } from '@/paginas/semana/semanaDeLaVista'
import { useAccionesDelPlan } from '@/paginas/semana/useAccionesDelPlan'
import { useCopiarLaSemanaAnterior } from '@/paginas/semana/useCopiarLaSemanaAnterior'
import { ZonaDeLaSemana } from '@/paginas/semana/ZonaDeLaSemana'

type HojaAbierta = { origen: HTMLElement | null } & (
  | { tipo: 'planear'; dia: string }
  | { tipo: 'cocinar'; receta: Comida; desde: Planeada }
  | { tipo: 'cambiar' | 'copiar' | 'mover'; planeada: Planeada }
)

function Formulario({ hoja }: { hoja: HojaAbierta }) {
  const { origen } = hoja
  switch (hoja.tipo) {
    case 'planear':
      return <HojaDePlanear dia={hoja.dia} origen={origen} />
    case 'cocinar':
      return <HojaDeCocinar receta={hoja.receta} desde={hoja.desde} origen={origen} />
    case 'cambiar':
      return <HojaDeCambiar planeada={hoja.planeada} origen={origen} />
    case 'copiar':
      return <HojaDeCopiar planeada={hoja.planeada} origen={origen} />
    case 'mover':
      return <HojaDeMover planeada={hoja.planeada} origen={origen} />
  }
}

/** Lo planeado de lunes a domingo. Sin `?desde=` es la semana actual. */
export default function Semana() {
  const hoy = diaDeHoy(undefined, useAhora())
  const [parametros, setParametros] = useSearchParams()
  const lunes = leerSemana(parametros.get('desde'), hoy)
  const domingo = sumarDias(lunes, 6)

  const plan = usePlan(lunes, domingo)
  const eventos = useEventos(lunes, domingo)
  const objetivos = useObjetivos()
  const preferencias = usePreferencias()
  // Hasta saberlo, ocultos.
  const ocultarNumeros = preferencias.data?.ocultar_numeros ?? true

  const { dialogo, saltear, duplicar, borrar } = useAccionesDelPlan()
  const copia = useCopiarLaSemanaAnterior(lunes)

  // Cada apertura lleva otra `key`: la hoja se cierra sola y la siguiente arranca de cero.
  const [hoja, setHoja] = useState<{ vez: number; abierta: HojaAbierta | null }>({
    vez: 0,
    abierta: null,
  })
  const abrir = (abierta: HojaAbierta) => {
    cerrarAvisos()
    setHoja(({ vez }) => ({ vez: vez + 1, abierta }))
  }

  const irA = (nuevo: string) =>
    setParametros(nuevo === lunesDe(hoy) ? {} : { desde: nuevo }, {
      replace: true,
      preventScrollReset: true,
    })

  const sinEventos = useFalloConReintento(eventos, lunes)
  const sinObjetivos = useFalloConReintento(objetivos)
  const sinPreferencias = useFalloConReintento(preferencias)
  // Los eventos se esperan para que las tarjetas no salten, pero si fallan no tapan el plan, tampoco al reintentar.
  const listo = eventos.data !== undefined || sinEventos.fallo
  const consulta =
    listo || plan.data === undefined
      ? plan
      : { ...plan, data: undefined, isError: false, fetchStatus: 'fetching' as const }

  return (
    <PaginaAntojo title={tituloDeLaSemana(lunes, hoy)} tituloDeLaPestana="Semana">
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1">
        <NavegacionDeSemanas lunes={lunes} hoy={hoy} onLunes={irA} />
        {/* En una semana que ya pasó no queda nada por planear. */}
        {domingo < hoy ? null : (
          <Button
            variant="tonal"
            size="lg"
            multilinea
            className="px-5 aria-disabled:opacity-(--md-disabled-content)"
            aria-disabled={copia.copiando}
            onClick={() => void copia.copiar()}
          >
            {copia.copiando ? <Spinner /> : <CopyPlus aria-hidden="true" />}
            Copiar la semana anterior
          </Button>
        )}
      </div>
      <ZonaDeLaSemana plan={plan.data}>
        <Consulta
          key={lunes}
          consulta={consulta}
          siFalla="No pudimos traer lo que planeaste"
          cargando={
            <div className={GRILLA}>
              {diasDeLaSemana(lunes).map((dia) => (
                <Skeleton key={dia} className="h-40 rounded-lg" />
              ))}
            </div>
          }
        >
          {(planeadas) => (
            <div className="flex flex-col gap-3">
              {sinEventos.fallo ? (
                <AvisoDeFallo
                  texto="No pudimos traer los eventos de esta semana."
                  reintentando={sinEventos.reintentando}
                  onReintentar={() => void eventos.refetch()}
                />
              ) : null}
              {sinPreferencias.fallo ? (
                <AvisoDeFallo
                  texto="No pudimos leer tus preferencias, así que los números quedan ocultos."
                  reintentando={sinPreferencias.reintentando}
                  onReintentar={() => void preferencias.refetch()}
                />
              ) : null}
              {!ocultarNumeros && sinObjetivos.fallo ? (
                <AvisoDeFallo
                  texto="No pudimos traer tu objetivo."
                  reintentando={sinObjetivos.reintentando}
                  onReintentar={() => void objetivos.refetch()}
                />
              ) : null}
              {planeadas.length === 0 ? (
                <EstadoVacio
                  className="py-4"
                  icono={CalendarDays}
                  titulo="Esta semana no tiene nada planeado"
                  ayuda="Si querés, agregá algo en el día que te sirva."
                />
              ) : null}
              <DiasDeLaSemana
                lunes={lunes}
                hoy={hoy}
                planeadas={planeadas}
                eventos={eventos.data ?? []}
                objetivos={sinObjetivos.fallo ? [] : objetivos.data}
                ocultarNumeros={ocultarNumeros}
                onAgregar={(dia, origen) => abrir({ tipo: 'planear', dia, origen })}
                onEditar={(planeada, origen) => abrir({ tipo: 'cambiar', planeada, origen })}
                onCopiar={(planeada, origen) => abrir({ tipo: 'copiar', planeada, origen })}
                onMover={(planeada, origen) => abrir({ tipo: 'mover', planeada, origen })}
                onCocinar={(desde, origen) => {
                  const receta = recetaPorCocinar(desde)
                  if (receta) abrir({ tipo: 'cocinar', receta, desde, origen })
                }}
                onDuplicar={(planeada) => void duplicar(planeada)}
                onSaltear={(planeada, salteada) => void saltear(planeada, salteada)}
                onBorrar={(planeada) => void borrar(planeada)}
              />
            </div>
          )}
        </Consulta>
      </ZonaDeLaSemana>
      {hoja.abierta ? <Formulario key={hoja.vez} hoja={hoja.abierta} /> : null}
      {dialogo}
      {copia.dialogo}
    </PaginaAntojo>
  )
}
