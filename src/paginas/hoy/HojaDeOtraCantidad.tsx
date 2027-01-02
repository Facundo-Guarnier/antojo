import { useState } from 'react'
import type { Planeada } from '@/datos/plan'
import { useTandas } from '@/datos/tandas'
import {
  escribirLoQueQueda,
  escribirNumero,
  leerPorciones,
  leerPorcionesDe,
} from '@/paginas/cocina/porciones'
import { SelectorDePorciones } from '@/paginas/cocina/SelectorDePorciones'
import { Hoja } from '@/paginas/hoy/Hoja'
import { PieDeHoja } from '@/paginas/semana/PieDeHoja'

/** Lo que entra en una planeada. */
const MAXIMO = 50

interface Props {
  planeada: Planeada
  origen: HTMLElement | null
  /** La misma, con las porciones que se comieron. */
  onComi: (planeada: Planeada) => void
}

/** Lo planeado, pero más o menos porciones. Nace abierta y se cierra sola: del resto avisa la pantalla. */
export function HojaDeOtraCantidad({ planeada, origen, onComi }: Props) {
  const { nombre, porciones, tanda_id } = planeada
  const [abierta, setAbierta] = useState(true)
  const inicial = escribirNumero(porciones)
  const [texto, setTexto] = useState(inicial)
  const [error, setError] = useState<string | null>(null)
  // Sin saber cuántas quedan, decide la base.
  const sobra = useTandas().data?.find((t) => t.id === tanda_id)
  // Sin tocarlas vale la cuenta exacta, no la que se muestra con dos decimales.
  const escritas = texto === inicial ? { valor: porciones } : leerPorciones(texto, MAXIMO)
  const leidas = sobra && texto !== inicial ? leerPorcionesDe(sobra, texto) : escritas

  function comer() {
    if (leidas.valor === undefined) {
      setError('Revisá cuántas porciones.')
      return
    }
    setAbierta(false)
    onComi({ ...planeada, porciones: leidas.valor })
  }

  return (
    <Hoja
      abierta={abierta}
      hayCambios={() => false}
      onCerrar={() => setAbierta(false)}
      origen={origen}
      titulo={`Comí «${nombre}»`}
    >
      <SelectorDePorciones
        etiqueta="Cuántas porciones"
        apoyo={sobra ? `${escribirLoQueQueda(sobra.quedan)}.` : undefined}
        texto={texto}
        error={leidas.error}
        onTexto={(t) => {
          setTexto(t)
          setError(null)
        }}
      />
      <PieDeHoja
        error={error}
        ocupada={false}
        accion={{ quieta: 'Registrar', ocupada: 'Registrando…' }}
        onAccion={comer}
      />
    </Hoja>
  )
}
