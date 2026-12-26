import { CalendarDays, Plus } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { EsqueletoLista } from '@/components/esqueleto-lista'
import { EstadoVacio } from '@/components/estado-vacio'
import { PaginaAntojo } from '@/components/shell/PaginaAntojo'
import { Button } from '@/components/ui/button'
import { Fab } from '@/components/ui/fab'
import { usePreferencias } from '@/datos/preferencias'
import { useRegistrosDelDia, type Registro } from '@/datos/registros'
import { diaDeHoy, sumarDias } from '@/lib/dia'
import { cerrarAvisos } from '@/paginas/hoy/avisos'
import { CierreDelDia } from '@/paginas/hoy/CierreDelDia'
import { ComidasDelDia } from '@/paginas/hoy/ComidasDelDia'
import { Consulta } from '@/paginas/hoy/Consulta'
import { conMayuscula, fechaLarga, leerDia, nombreDelDia } from '@/paginas/hoy/diaDeLaVista'
import { HojaDeEditar } from '@/paginas/hoy/HojaDeEditar'
import { HojaDeRegistrar } from '@/paginas/hoy/HojaDeRegistrar'
import { NavegacionDeDias } from '@/paginas/hoy/NavegacionDeDias'
import { ResumenDelDia } from '@/paginas/hoy/ResumenDelDia'
import { useAccionesDeRegistro } from '@/paginas/hoy/useAccionesDeRegistro'
import { useAhora } from '@/paginas/hoy/useAhora'
import { ZonaDeComidas } from '@/paginas/hoy/ZonaDeComidas'

type HojaAbierta = { origen: HTMLElement | null } & (
  { tipo: 'registrar' } | { tipo: 'editar'; registro: Registro }
)

/** Un día: lo que se comió y cómo estuvo. Sin `?dia=` es hoy, y sigue siéndolo cuando dan las 04:00. */
export default function Hoy() {
  const hoy = diaDeHoy(undefined, useAhora())
  const [parametros, setParametros] = useSearchParams()
  const dia = leerDia(parametros.get('dia'), hoy) ?? hoy
  const registros = useRegistrosDelDia(dia)
  // Hasta saberlo, ocultos.
  const ocultarNumeros = usePreferencias().data?.ocultar_numeros ?? true
  const { dialogo, avisarRegistrado, repetir, borrar } = useAccionesDeRegistro(hoy)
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
    formulario = (
      <HojaDeRegistrar
        key={hoja.vez}
        dia={dia}
        hoy={hoy}
        origen={hoja.abierta.origen}
        ocultarNumeros={ocultarNumeros}
        onRegistrado={avisarRegistrado}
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
  }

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
        <ZonaDeComidas registros={registros.data}>
          <Consulta
            key={`comidas-${dia}`}
            consulta={registros}
            siFalla="No pudimos traer lo que registraste"
            cargando={<EsqueletoLista filas={3} />}
          >
            {(delDia) =>
              delDia.length === 0 ? (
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
        <CierreDelDia key={dia} dia={dia} />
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
