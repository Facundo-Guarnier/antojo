import { CalendarPlus, Utensils } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'
import { CardSeccion } from '@/components/card-seccion'
import { EsqueletoLista } from '@/components/esqueleto-lista'
import { TACTIL } from '@/components/eventos/tactil'
import { Button } from '@/components/ui/button'
import { ListItem } from '@/components/ui/list-item'
import type { Evento } from '@/datos/eventos'
import { estadoDe, fueOtraCosa, usePlan, type Planeada } from '@/datos/plan'
import { useRegistrosDelDia } from '@/datos/registros'
import { horaEnZona } from '@/lib/dia'
import { parsearInstante } from '@/lib/fechas'
import { ETIQUETA_DEL_MOMENTO } from '@/paginas/comidas/momentos'
import { Consulta } from '@/paginas/hoy/Consulta'
import { momentoPropuesto } from '@/paginas/hoy/cuando'
import { HojaDePlanear } from '@/paginas/semana/HojaDePlanear'

const ESTADO = {
  comida: 'comida',
  salteada: 'salteada',
  'sin-registrar': 'sin registrar',
  planeada: 'planeada',
} as const

function describirPlaneada(planeada: Planeada, evento: Evento, hoy: string): string {
  return [
    ETIQUETA_DEL_MOMENTO[planeada.momento],
    fueOtraCosa(planeada) ? 'comiste otra cosa' : ESTADO[estadoDe(planeada, hoy)],
    planeada.evento_id === evento.id ? 'para este evento' : null,
  ]
    .filter(Boolean)
    .join(' · ')
}

function Lista({
  titulo,
  vacia,
  comidas,
}: {
  titulo: string
  vacia: string
  comidas: { id: string; nombre: string; detalle: string }[]
}) {
  const id = useId()
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <h3 id={id} className="text-m3-title-sm">
        {titulo}
      </h3>
      {comidas.length === 0 ? (
        <p className="text-m3-body-md text-on-surface-variant">{vacia}</p>
      ) : (
        <ul
          aria-labelledby={id}
          className="divide-y divide-outline-variant rounded-md bg-surface-container-highest"
        >
          {comidas.map(({ id: clave, nombre, detalle }) => (
            <li key={clave}>
              <ListItem
                headline={<span className="block wrap-break-word whitespace-normal">{nombre}</span>}
                supporting={
                  <span className="block wrap-break-word whitespace-normal">{detalle}</span>
                }
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

const cargando: ReactNode = <EsqueletoLista filas={1} />

function LoPlaneado({ evento, hoy }: { evento: Evento; hoy: string }) {
  return (
    <Consulta
      consulta={usePlan(evento.dia)}
      siFalla="No pudimos traer lo planeado"
      cargando={cargando}
    >
      {(plan) => (
        <Lista
          titulo="Planeado"
          vacia="No planeaste nada para ese día."
          comidas={plan.map((p) => ({
            id: p.id,
            nombre: p.nombre,
            detalle: describirPlaneada(p, evento, hoy),
          }))}
        />
      )}
    </Consulta>
  )
}

function LoComido({ dia }: { dia: string }) {
  return (
    <Consulta
      consulta={useRegistrosDelDia(dia)}
      siFalla="No pudimos traer lo que comiste"
      cargando={cargando}
    >
      {(registros) => (
        <Lista
          titulo="Comido"
          vacia="No hay nada anotado ese día."
          comidas={registros.map((r) => {
            const instante = parsearInstante(r.comido_en)
            return {
              id: r.id,
              nombre: r.nombre,
              detalle: [
                ETIQUETA_DEL_MOMENTO[r.momento],
                instante ? horaEnZona(instante, r.zona) : null,
              ]
                .filter(Boolean)
                .join(' · '),
            }
          })}
        />
      )}
    </Consulta>
  )
}

/** Lo planeado y lo comido el día del evento, sin números. Es un vistazo: se corrige desde el día o la semana. */
export function ComidasDelEvento({ evento, hoy }: { evento: Evento; hoy: string }) {
  // Cada apertura lleva otra `key`: la hoja se cierra sola y la siguiente arranca de cero.
  const [hoja, setHoja] = useState<{ vez: number; origen: HTMLElement } | null>(null)
  return (
    <>
      <CardSeccion
        titulo="Las comidas de ese día"
        icono={<Utensils aria-hidden="true" />}
        acciones={
          evento.dia >= hoy ? (
            <Button
              variant="tonal"
              className={TACTIL}
              onClick={(e) => {
                const origen = e.currentTarget
                setHoja((h) => ({ vez: (h?.vez ?? 0) + 1, origen }))
              }}
            >
              <CalendarPlus aria-hidden="true" />
              Planear una comida
            </Button>
          ) : undefined
        }
      >
        <LoPlaneado evento={evento} hoy={hoy} />
        {evento.dia <= hoy ? <LoComido dia={evento.dia} /> : null}
      </CardSeccion>
      {hoja ? (
        <HojaDePlanear
          key={hoja.vez}
          dia={evento.dia}
          momento={evento.hora ? momentoPropuesto(evento.hora) : undefined}
          evento_id={evento.id}
          origen={hoja.origen}
        />
      ) : null}
    </>
  )
}
