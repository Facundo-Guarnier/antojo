import { ChefHat } from 'lucide-react'
import { useRef, useState } from 'react'
import { EsqueletoLista } from '@/components/esqueleto-lista'
import { EstadoVacio } from '@/components/estado-vacio'
import { Button } from '@/components/ui/button'
import { esReceta, useComidas, type Comida } from '@/datos/comidas'
import { useTandas, type Tanda } from '@/datos/tandas'
import type { Momento } from '@/datos/registros'
import { diaDeHoy } from '@/lib/dia'
import { ConsultaDeTandas } from '@/paginas/cocina/ConsultaDeTandas'
import {
  describirTanda,
  escribirCuandoSeCocino,
  escribirNumero,
  leerPorciones,
  leerPorcionesDe,
} from '@/paginas/cocina/porciones'
import { SelectorDePorciones } from '@/paginas/cocina/SelectorDePorciones'
import { Consulta } from '@/paginas/hoy/Consulta'
import { describirComida } from '@/paginas/hoy/describirRegistro'
import { Opciones } from '@/paginas/hoy/Opciones'

/** Lo que entra en una planeada. */
const MAXIMO = 50

interface Props {
  momento: Momento
  guardando: string | null
  /** Cuántas, como se escribieron. */
  texto: string
  onTexto: (texto: string) => void
  /** Las que tiene la planeada, si se está cambiando. */
  porciones?: number
  /** El id de la receta o de la tanda planeada ahora. */
  actual?: string | null
  onReceta: (receta: Comida, porciones: number) => void
  onSobra: (tanda: Tanda, porciones: number) => void
  onAOjo: () => void
  /** Deja la misma receta o sobra con otras porciones. Solo si se está cambiando una. */
  onGuardar?: (porciones: number) => void
}

/** Cuántas porciones, y de qué: de algo ya cocinado o de una receta para cocinar. */
export function ElegirReceta({
  momento,
  guardando,
  texto,
  onTexto,
  porciones = 1,
  actual,
  onReceta,
  onSobra,
  onAOjo,
  onGuardar,
}: Props) {
  const [hoy] = useState(() => diaDeHoy())
  const lista = useRef<HTMLDivElement>(null)
  const comidas = useComidas()
  const tandas = useTandas()
  const inicial = escribirNumero(porciones)
  const [noAlcanza, setNoAlcanza] = useState<string>()
  // Sin tocarlas vale la cuenta exacta, no la que se muestra con dos decimales.
  const leidas = texto === inicial ? { valor: porciones } : leerPorciones(texto, MAXIMO)

  const recetas = (comidas.data ?? []).filter(esReceta)
  const primero = (c: Comida) => (c.momento === momento ? 0 : c.momento === null ? 1 : 2)
  const enOrden = [...recetas].sort((a, b) => primero(a) - primero(b))

  function elegirSobra(tanda: Tanda) {
    const deEsta = leerPorcionesDe(tanda, texto)
    if (deEsta.error !== undefined) setNoAlcanza(deEsta.error)
    else onSobra(tanda, deEsta.valor)
  }

  /** Una tanda que ya no tiene porciones no viene: ahí decide la base. */
  function guardarLaMisma() {
    const sobra = tandas.data?.find((t) => t.id === actual)
    const nuevas = sobra && texto !== inicial ? leerPorcionesDe(sobra, texto) : leidas
    if (nuevas.valor === undefined) setNoAlcanza(nuevas.error)
    else onGuardar?.(nuevas.valor)
  }

  if (comidas.data && recetas.length === 0 && tandas.data?.length === 0) {
    return (
      <EstadoVacio
        className="py-8"
        icono={ChefHat}
        titulo="Todavía no tenés recetas"
        ayuda="Se crean en Comidas, con las porciones que rinden. Mientras tanto, podés escribirla a ojo."
        accion={
          <Button variant="tonal" size="lg" onClick={onAOjo}>
            Escribirla a ojo
          </Button>
        }
      />
    )
  }

  return (
    <div
      ref={lista}
      role="group"
      aria-label="Recetas y sobras"
      tabIndex={-1}
      className="flex flex-col gap-4 focus-visible:outline-hidden"
    >
      <div className="flex flex-wrap items-end justify-between gap-2">
        <SelectorDePorciones
          etiqueta="Cuántas porciones"
          texto={texto}
          error={noAlcanza ?? leidas.error}
          onTexto={(t) => {
            onTexto(t)
            setNoAlcanza(undefined)
          }}
        />
        {onGuardar ? (
          <Button
            size="lg"
            className="ml-auto aria-disabled:opacity-(--md-disabled-content)"
            // Ocupado y no deshabilitado: así no pierde el foco.
            aria-disabled={guardando !== null}
            aria-busy={guardando !== null && guardando === actual}
            onClick={guardarLaMisma}
          >
            Guardar
          </Button>
        ) : null}
      </div>
      <ConsultaDeTandas destino={() => lista.current}>
        {(todas) => (
          <Opciones
            titulo="En la heladera"
            detalleEntero
            guardando={guardando}
            actual={actual}
            opciones={todas.map((t) => ({
              id: t.id,
              nombre: t.nombre,
              detalle: `${describirTanda(t)} · ${escribirCuandoSeCocino(t.cocinada_el, hoy)}`,
              elegir: () => elegirSobra(t),
            }))}
          />
        )}
      </ConsultaDeTandas>
      <Consulta
        consulta={comidas}
        siFalla="No pudimos traer tus recetas"
        cargando={<EsqueletoLista filas={3} />}
      >
        {() => (
          <Opciones
            titulo="Para cocinar"
            guardando={guardando}
            actual={actual}
            opciones={enOrden.map((c) => ({
              id: c.id,
              nombre: c.nombre,
              detalle: describirComida(c),
              elegir: () => {
                if (leidas.valor !== undefined) onReceta(c, leidas.valor)
              },
            }))}
          />
        )}
      </Consulta>
    </div>
  )
}
