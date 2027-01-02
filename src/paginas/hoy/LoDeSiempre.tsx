import { Utensils } from 'lucide-react'
import { useRef, useState } from 'react'
import { EsqueletoLista } from '@/components/esqueleto-lista'
import { EstadoVacio } from '@/components/estado-vacio'
import { Button } from '@/components/ui/button'
import { normalizar } from '@/datos/alimentos'
import { esReceta, useComidas, type Comida } from '@/datos/comidas'
import { useRecientes, type Momento, type Registro } from '@/datos/registros'
import { useTandas, type Tanda } from '@/datos/tandas'
import { ConsultaDeTandas } from '@/paginas/cocina/ConsultaDeTandas'
import { ElegirSobra } from '@/paginas/cocina/ElegirSobra'
import { Consulta } from '@/paginas/hoy/Consulta'
import { describirComida, describirRegistro } from '@/paginas/hoy/describirRegistro'
import { Opciones } from '@/paginas/hoy/Opciones'
import { ETIQUETA_DEL_MOMENTO } from '@/paginas/comidas/momentos'

interface Props {
  momento: Momento
  hoy: string
  /** El id de lo que se está registrando. */
  guardando: string | null
  /** Una habitual, o una porción de una receta. */
  onComida: (comida: Comida) => void
  onSobra: (tanda: Tanda, porciones: number) => void
  onReciente: (registro: Registro) => void
  onArmar: () => void
}

/** Lo que hay en la heladera, habituales, recetas y recientes del momento: un toque y queda registrado. */
export function LoDeSiempre({
  momento,
  hoy,
  guardando,
  onComida,
  onSobra,
  onReciente,
  onArmar,
}: Props) {
  const lista = useRef<HTMLDivElement>(null)
  const tandas = useTandas()
  const comidas = useComidas()
  const recientes = useRecientes(momento)
  /** Tocar «Ver las de otros momentos» lo hace desaparecer: el foco sigue en la primera que se sumó. */
  const [primeraDeOtras, setPrimeraDeOtras] = useState<string>()
  const todas = primeraDeOtras !== undefined

  const sueltas = (comidas.data ?? []).filter((c) => !esReceta(c))
  const deOtroMomento = (c: Comida) => c.momento !== null && c.momento !== momento
  const delMomento = [
    ...sueltas.filter((c) => c.momento === momento),
    ...sueltas.filter((c) => c.momento === null),
  ]
  const otras = sueltas.filter(deOtroMomento)
  const todasLasRecetas = (comidas.data ?? []).filter(esReceta)
  const recetas = [
    ...todasLasRecetas.filter((c) => !deOtroMomento(c)),
    ...todasLasRecetas.filter(deOtroMomento),
  ]
  const habituales = todas ? [...delMomento, ...otras] : delMomento
  // Una habitual recién comida ya está arriba, y lo que queda de una tanda también.
  const yaEsta = (r: Registro) =>
    (tandas.data ?? []).some((t) => t.id === r.tanda_id) ||
    [...habituales, ...recetas].some(
      (c) => c.id === r.comida_id && normalizar(c.nombre) === normalizar(r.nombre)
    )
  const nuevas = (recientes.data ?? []).filter((r) => !yaEsta(r))
  const nadaDeNada =
    comidas.data?.length === 0 && recientes.data?.length === 0 && tandas.data?.length === 0

  const enElMomento = ETIQUETA_DEL_MOMENTO[momento].toLowerCase()

  if (nadaDeNada) {
    return (
      <EstadoVacio
        className="py-8"
        icono={Utensils}
        titulo={`Todavía no hay nada para repetir en ${enElMomento}`}
        ayuda="Lo que registres en este momento va a aparecer acá, para volver a anotarlo con un toque. Si cambiás el momento, ves lo de ese."
        accion={
          <Button variant="tonal" onClick={onArmar}>
            Buscar alimentos
          </Button>
        }
      />
    )
  }

  return (
    <div
      ref={lista}
      role="group"
      aria-label="Lo de siempre"
      tabIndex={-1}
      className="flex flex-col gap-6 focus-visible:outline-hidden"
    >
      <ConsultaDeTandas destino={() => lista.current}>
        {(todasLasTandas) => (
          <ElegirSobra tandas={todasLasTandas} hoy={hoy} guardando={guardando} onSobra={onSobra} />
        )}
      </ConsultaDeTandas>
      <Consulta
        consulta={comidas}
        siFalla="No pudimos traer tus comidas habituales"
        cargando={<EsqueletoLista filas={2} />}
      >
        {() => (
          <>
            <Opciones
              titulo="Habituales"
              guardando={guardando}
              enfocar={primeraDeOtras}
              opciones={habituales.map((c) => ({
                id: c.id,
                nombre: c.nombre,
                detalle: describirComida(c),
                elegir: () => onComida(c),
              }))}
            />
            {!todas && otras.length > 0 ? (
              <Button
                variant="text"
                size="lg"
                multilinea
                className="self-start px-4"
                onClick={() => setPrimeraDeOtras(otras[0].id)}
              >
                Ver las habituales de otros momentos ({otras.length})
              </Button>
            ) : null}
            <Opciones
              titulo="Recetas: una porción"
              guardando={guardando}
              opciones={recetas.map((c) => ({
                id: c.id,
                nombre: c.nombre,
                detalle: describirComida(c),
                elegir: () => onComida(c),
              }))}
            />
          </>
        )}
      </Consulta>
      <Consulta
        consulta={recientes}
        siFalla="No pudimos traer lo último que registraste"
        cargando={<EsqueletoLista filas={2} />}
      >
        {() => (
          <Opciones
            titulo={`Lo último en ${enElMomento}`}
            guardando={guardando}
            opciones={nuevas.map((r) => ({
              id: r.id,
              nombre: r.nombre,
              detalle: describirRegistro(r),
              elegir: () => onReciente(r),
            }))}
          />
        )}
      </Consulta>
    </div>
  )
}
