import { CalendarDays, Plus } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { EsqueletoLista } from '@/components/esqueleto-lista'
import { EstadoVacio } from '@/components/estado-vacio'
import { EventosDelDia } from '@/components/eventos/EventosDelDia'
import { PaginaAntojo } from '@/components/shell/PaginaAntojo'
import { Button } from '@/components/ui/button'
import { Fab } from '@/components/ui/fab'
import type { Comida } from '@/datos/comidas'
import { usePreferencias } from '@/datos/preferencias'
import { usePlan, type Planeada } from '@/datos/plan'
import { useRegistrosDelDia, type Registro } from '@/datos/registros'
import { diaDeHoy, sumarDias } from '@/lib/dia'
import { HojaDeCocinar } from '@/paginas/cocina/HojaDeCocinar'
import { cerrarAvisos } from '@/paginas/hoy/avisos'
import { CierreDelDia } from '@/paginas/hoy/CierreDelDia'
import { ComidasDelDia } from '@/paginas/hoy/ComidasDelDia'
import { Consulta } from '@/paginas/hoy/Consulta'
import { conMayuscula, fechaLarga, leerDia, nombreDelDia } from '@/paginas/hoy/diaDeLaVista'
import { HojaDeEditar } from '@/paginas/hoy/HojaDeEditar'
import { HojaDeOtraCantidad } from '@/paginas/hoy/HojaDeOtraCantidad'
import { HojaDeRegistrar } from '@/paginas/hoy/HojaDeRegistrar'
import { LoPlaneado } from '@/paginas/hoy/LoPlaneado'
import { NavegacionDeDias } from '@/paginas/hoy/NavegacionDeDias'
import { faltaResolver, recetaPorCocinar } from '@/paginas/hoy/planeadas'
import { ResumenDelDia } from '@/paginas/hoy/ResumenDelDia'
import { useAccionesDeRegistro } from '@/paginas/hoy/useAccionesDeRegistro'
import { useAccionesDelPlan } from '@/paginas/hoy/useAccionesDelPlan'
import { useAhora } from '@/paginas/hoy/useAhora'
import { ZonaDeComidas } from '@/paginas/hoy/ZonaDeComidas'

type HojaAbierta = { origen: HTMLElement | null } & (
  | { tipo: 'registrar'; enLugarDe?: Planeada }
  | { tipo: 'editar'; registro: Registro }
  | { tipo: 'otra-cantidad'; planeada: Planeada }
  | { tipo: 'cocinar'; receta: Comida; desde: Planeada }
)

/** Un día: lo que se comió y cómo estuvo. Sin `?dia=` es hoy, y sigue siéndolo cuando dan las 04:00. */
export default function Hoy() {
  const hoy = diaDeHoy(undefined, useAhora())
  const [parametros, setParametros] = useSearchParams()
  const dia = leerDia(parametros.get('dia'), hoy) ?? hoy
  const registros = useRegistrosDelDia(dia)
  const plan = usePlan(dia)
  // Hasta saberlo, ocultos.
  const ocultarNumeros = usePreferencias().data?.ocultar_numeros ?? true
  const { dialogo, avisarRegistrado, repetir, borrar } = useAccionesDeRegistro(hoy)
  const { avisarOtraCosa, comi, saltee, noSaltee, ocupadas } = useAccionesDelPlan(avisarRegistrado)
  // Cada apertura lleva otra `key`: la hoja se cierra sola y la siguiente arranca de cero.
  const [hoja, setHoja] = useState<{ vez: number; abierta: HojaAbierta | null }>({
    vez: 0,
    abierta: null,
  })
  const abrir = (abierta: HojaAbierta) => {
    cerrarAvisos()
    setHoja(({ vez }) => ({ vez: vez + 1, abierta }))
  }
  const abrirRegistrar = (origen: HTMLElement) => abrir({ tipo: 'registrar', origen })

  const irA = (nuevo: string) =>
    setParametros(nuevo === hoy ? {} : { dia: nuevo }, { replace: true, preventScrollReset: true })

  let formulario: ReactNode = null
  if (hoja.abierta?.tipo === 'registrar') {
    const { enLugarDe } = hoja.abierta
    formulario = (
      <HojaDeRegistrar
        key={hoja.vez}
        dia={dia}
        hoy={hoy}
        origen={hoja.abierta.origen}
        ocultarNumeros={ocultarNumeros}
        enLugarDe={enLugarDe}
        onRegistrado={(...registrado) =>
          enLugarDe ? avisarOtraCosa(enLugarDe, ...registrado) : avisarRegistrado(...registrado)
        }
      />
    )
  } else if (hoja.abierta?.tipo === 'editar') {
    formulario = (
      <HojaDeEditar
        key={hoja.vez}
        registro={hoja.abierta.registro}
        origen={hoja.abierta.origen}
        ocultarNumeros={ocultarNumeros}
      />
    )
  } else if (hoja.abierta?.tipo === 'otra-cantidad') {
    formulario = (
      <HojaDeOtraCantidad
        key={hoja.vez}
        planeada={hoja.abierta.planeada}
        origen={hoja.abierta.origen}
        onComi={(planeada) => void comi(planeada)}
      />
    )
  } else if (hoja.abierta?.tipo === 'cocinar') {
    const { receta, desde, origen } = hoja.abierta
    formulario = <HojaDeCocinar key={hoja.vez} receta={receta} desde={desde} origen={origen} />
  }

  const quedaAlgoPlaneado = (plan.data ?? []).some((p) => faltaResolver(p, hoy))
  const esCercano = dia >= sumarDias(hoy, -1)
  return (
    <PaginaAntojo
      title={conMayuscula(nombreDelDia(dia, hoy))}
      tituloDeLaPestana={dia === hoy ? 'Hoy' : 'Un día'}
      subtitle={esCercano ? conMayuscula(fechaLarga(dia, hoy)) : undefined}
      actions={
        <Button className="max-[600px]:hidden" onClick={(e) => abrirRegistrar(e.currentTarget)}>
          <Plus aria-hidden="true" />
          Registrar
        </Button>
      }
    >
      <NavegacionDeDias dia={dia} hoy={hoy} onDia={irA} />
      <div className="grid items-start gap-6 min-[840px]:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
        <div className="flex min-w-0 flex-col gap-6">
          <LoPlaneado
            key={`plan-${dia}`}
            plan={plan}
            hoy={hoy}
            ocultarNumeros={ocultarNumeros}
            ocupadas={ocupadas}
            onComi={(planeada) => void comi(planeada)}
            onOtraCantidad={(planeada, origen) =>
              abrir({ tipo: 'otra-cantidad', planeada, origen })
            }
            onOtraCosa={(enLugarDe, origen) => abrir({ tipo: 'registrar', enLugarDe, origen })}
            onSaltee={(planeada) => void saltee(planeada)}
            onCocinar={(desde, origen) => {
              const receta = recetaPorCocinar(desde)
              if (receta) abrir({ tipo: 'cocinar', receta, desde, origen })
            }}
            onNoSaltee={(planeada) => void noSaltee(planeada)}
          />
          <ZonaDeComidas registros={registros.data}>
            <Consulta
              key={`comidas-${dia}`}
              consulta={registros}
              siFalla="No pudimos traer lo que registraste"
              cargando={<EsqueletoLista filas={3} />}
            >
              {(delDia) =>
                delDia.length === 0 && quedaAlgoPlaneado ? (
                  <p className="px-1 text-m3-body-md text-on-surface-variant">
                    {dia === hoy ? 'Todavía no anotaste nada.' : 'Este día no tiene nada anotado.'}
                  </p>
                ) : delDia.length === 0 ? (
                  <EstadoVacio
                    className="py-8"
                    icono={CalendarDays}
                    titulo={
                      dia === hoy ? 'Todavía no anotaste nada' : 'Este día no tiene nada anotado'
                    }
                    ayuda="Podés elegir algo de lo que comés siempre, buscar alimentos o anotarlo a ojo."
                    accion={
                      <Button variant="tonal" onClick={(e) => abrirRegistrar(e.currentTarget)}>
                        Registrar una comida
                      </Button>
                    }
                  />
                ) : (
                  <div className="flex min-w-0 flex-col gap-6">
                    <ResumenDelDia dia={dia} registros={delDia} />
                    <ComidasDelDia
                      registros={delDia}
                      ocultarNumeros={ocultarNumeros}
                      onEditar={(registro, origen) => abrir({ tipo: 'editar', registro, origen })}
                      onRepetir={(registro) => void repetir(registro)}
                      onBorrar={(registro) => void borrar(registro)}
                    />
                  </div>
                )
              }
            </Consulta>
          </ZonaDeComidas>
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <EventosDelDia key={`eventos-${dia}`} dia={dia} hoy={hoy} />
          <CierreDelDia key={dia} dia={dia} />
        </div>
      </div>
      <Fab
        data-flotante="compacto"
        className="fixed right-4 bottom-[calc(var(--barra-inferior-alto,env(safe-area-inset-bottom))+1rem)] z-20 min-[600px]:hidden teclado:hidden"
        icon={<Plus aria-hidden="true" />}
        label="Registrar"
        onClick={(e) => abrirRegistrar(e.currentTarget)}
      />
      {formulario}
      {dialogo}
    </PaginaAntojo>
  )
}
