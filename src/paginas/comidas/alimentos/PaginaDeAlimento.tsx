import { Archive, EllipsisVertical, Pencil, Trash2 } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { escribirGramos } from '@/components/alimentos/cantidades'
import { CardSeccion } from '@/components/card-seccion'
import { PaginaAntojo } from '@/components/shell/PaginaAntojo'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { IconButton } from '@/components/ui/icon-button'
import { esPropio, ETIQUETA_DEL_ESTADO, type Alimento } from '@/datos/alimentos'
import { aporte, sumarAportes } from '@/lib/nutricion'
import { AlimentoQueNoEsta } from '@/paginas/comidas/alimentos/AlimentoQueNoEsta'
import { esDeUsda, FUENTE, URL_DE_FOODDATA } from '@/paginas/comidas/alimentos/fuentes'
import { useAccionesDeAlimento } from '@/paginas/comidas/alimentos/useAccionesDeAlimento'
import { useAlimentoDeLaRuta } from '@/paginas/comidas/alimentos/useAlimentoDeLaRuta'
import { Carga } from '@/paginas/comidas/Carga'
import { TablaDeNutrientes } from '@/paginas/comidas/TablaDeNutrientes'
import { useOcultarNumeros } from '@/paginas/comidas/useOcultarNumeros'

const LISTA = '/comidas?pestana=alimentos'
const VOLVER = { a: LISTA, etiqueta: 'Volver a los alimentos' }

export default function PaginaDeAlimento() {
  const { consulta, alimento } = useAlimentoDeLaRuta()
  const navegar = useNavigate()
  const { dialogo, archivar, borrar } = useAccionesDeAlimento()
  const alTerminar = (hecho: boolean) => {
    if (hecho) void navegar(LISTA, { replace: true })
  }

  return (
    <PaginaAntojo
      title={alimento?.nombre ?? 'Alimento'}
      tituloDeLaPestana="Alimento"
      subtitle={alimento ? ETIQUETA_DEL_ESTADO[alimento.estado] : undefined}
      ancho="lectura"
      volver={VOLVER}
      actions={
        alimento && esPropio(alimento) ? (
          <>
            <Button asChild variant="tonal">
              <Link to={`/comidas/alimentos/${alimento.id}/editar`}>
                <Pencil aria-hidden="true" />
                Editar
              </Link>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <IconButton aria-label="Más acciones">
                  <EllipsisVertical aria-hidden="true" />
                </IconButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => void archivar(alimento, true).then(alTerminar)}>
                  <Archive aria-hidden="true" />
                  Archivar
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="text-error"
                  onSelect={() => void borrar(alimento).then(alTerminar)}
                >
                  <Trash2 aria-hidden="true" />
                  Borrar
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        ) : undefined
      }
    >
      <Carga consulta={consulta} siFalla="No pudimos traer el alimento">
        {() => (alimento ? <Detalle alimento={alimento} /> : <AlimentoQueNoEsta />)}
      </Carga>
      {dialogo}
    </PaginaAntojo>
  )
}

function Detalle({ alimento }: { alimento: Alimento }) {
  return (
    <div className="flex flex-col gap-4">
      <Valores alimento={alimento} />
      <CardSeccion
        titulo="Porciones caseras"
        descripcion={
          alimento.porciones.length === 0 ? 'No tiene ninguna: se anota en gramos.' : undefined
        }
      >
        {alimento.porciones.length > 0 ? (
          <ul className="flex flex-col">
            {alimento.porciones.map((p) => (
              <li
                key={p.id}
                className="flex min-h-10 items-center justify-between gap-4 text-m3-body-md"
              >
                <span className="min-w-0 wrap-break-word">1 {p.nombre}</span>
                <span className="shrink-0 text-on-surface-variant">{escribirGramos(p.gramos)}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </CardSeccion>
      <Fuente alimento={alimento} />
    </div>
  )
}

function Valores({ alimento }: { alimento: Alimento }) {
  const ocultar = useOcultarNumeros()
  const [mostrar, setMostrar] = useState(false)
  const titulo = useRef<HTMLHeadingElement>(null)
  if (ocultar && !mostrar) {
    return (
      <CardSeccion
        titulo="Valores cada 100 g"
        tituloRef={titulo}
        descripcion="Elegiste ocultar los números en Ajustes."
        acciones={
          <Button
            variant="tonal"
            onClick={() => {
              titulo.current?.focus()
              setMostrar(true)
            }}
          >
            Mostrar solo acá
          </Button>
        }
      />
    )
  }
  return (
    <CardSeccion titulo="Valores cada 100 g" tituloRef={titulo}>
      <TablaDeNutrientes valores={sumarAportes([aporte(alimento, 100)])} />
    </CardSeccion>
  )
}

function Fuente({ alimento }: { alimento: Alimento }) {
  const deUsda = esDeUsda(alimento)
  let texto: ReactNode = FUENTE[alimento.origen]
  if (deUsda) {
    texto = (
      <>
        <a
          href={URL_DE_FOODDATA}
          target="_blank"
          rel="noopener noreferrer"
          className="text-primary underline underline-offset-4"
        >
          {FUENTE[alimento.origen]}
        </a>
        , de Estados Unidos. Es el alimento más parecido de esa base: el que comés puede ser algo
        distinto.
      </>
    )
  }
  const propio = esPropio(alimento)
  const sinRevisar = !propio && alimento.revision === 'sin_revisar'
  return (
    <CardSeccion
      titulo="De dónde salen"
      extra={
        propio || sinRevisar ? (
          <Badge variant="outline">{propio ? 'Cargado por vos' : 'Sin revisar'}</Badge>
        ) : undefined
      }
      descripcion={
        <>
          <p>{texto}</p>
          {sinRevisar ? (
            <p className="mt-2">Todavía nadie controló estos valores ni sus porciones.</p>
          ) : null}
        </>
      }
    />
  )
}
