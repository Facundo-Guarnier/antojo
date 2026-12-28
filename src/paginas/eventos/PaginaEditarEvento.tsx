import { useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { pantallaDelDia } from '@/components/eventos/describirEvento'
import { PaginaAntojo } from '@/components/shell/PaginaAntojo'
import { useEvento } from '@/datos/eventos'
import { PARA_EDITAR, useAlDia } from '@/datos/paraEditar'
import { diaDeHoy } from '@/lib/dia'
import { Carga } from '@/paginas/comidas/Carga'
import { leerDiaDelEvento } from '@/paginas/eventos/borradorDeEvento'
import { EventoQueNoEsta } from '@/paginas/eventos/EventoQueNoEsta'
import { FormularioDeEvento } from '@/paginas/eventos/FormularioDeEvento'
import { noEsta } from '@/paginas/eventos/noEsta'

/** Crear un evento o cambiar uno. */
export default function PaginaEditarEvento() {
  const { id } = useParams()
  return id ? <Editar key={id} id={id} /> : <Crear />
}

function Crear() {
  const [parametros] = useSearchParams()
  // Fijos desde que se abre, aunque mientras tanto den las 04:00.
  const [{ dia, salirA }] = useState(() => {
    const hoy = diaDeHoy()
    const dia = leerDiaDelEvento(parametros.get('dia')) ?? hoy
    return { dia, salirA: pantallaDelDia(dia, hoy) }
  })
  return (
    <PaginaAntojo
      title="Evento nuevo"
      tituloDeLaPestana="Evento nuevo"
      ancho="lectura"
      volver={{ a: salirA, etiqueta: 'Volver' }}
    >
      <FormularioDeEvento dia={dia} salirA={salirA} />
    </PaginaAntojo>
  )
}

function Editar({ id }: { id: string }) {
  const consulta = useAlDia(useEvento(id, PARA_EDITAR))
  const detalle = `/eventos/${id}`
  return (
    <PaginaAntojo
      title="Editar evento"
      tituloDeLaPestana="Editar evento"
      ancho="lectura"
      volver={{ a: detalle, etiqueta: 'Volver al evento' }}
    >
      {consulta.data === undefined && noEsta(consulta.error) ? (
        <EventoQueNoEsta />
      ) : (
        <Carga consulta={consulta} siFalla="No pudimos traer el evento">
          {(evento) => <FormularioDeEvento evento={evento} dia={evento.dia} salirA={detalle} />}
        </Carga>
      )}
    </PaginaAntojo>
  )
}
