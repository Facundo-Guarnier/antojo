import type { Story } from '@ladle/react'
import { Search, Utensils } from 'lucide-react'
import type { ReactNode } from 'react'
import { EsqueletoLista } from '@/components/esqueleto-lista'
import { EstadoError, type CausaError } from '@/components/estado-error'
import { EstadoVacio } from '@/components/estado-vacio'
import { Button } from '@/components/ui/button'
import { ListItem } from '@/components/ui/list-item'

/** Los cuatro estados de toda consulta. Guía: `estados-y-errores.md` del hub. */
export default { title: 'Estados de consulta' }

const Marco = ({ titulo, children }: { titulo: string; children: ReactNode }) => (
  <section className="rounded-lg border border-outline-variant">
    <h2 className="border-b border-outline-variant px-4 py-2 text-m3-label-md text-on-surface-variant">
      {titulo}
    </h2>
    <div className="p-2">{children}</div>
  </section>
)

const Columna = ({ children }: { children: ReactNode }) => (
  <main className="mx-auto flex max-w-3xl flex-col gap-6 p-4">{children}</main>
)

/** En el orden en que se preguntan: el error antes que el vacío, porque una consulta que falló tampoco trae filas. */
export const LosCuatro: Story = () => (
  <Columna>
    <Marco titulo="1. Cargando">
      <EsqueletoLista filas={3} />
    </Marco>
    <Marco titulo="2. Error">
      <EstadoError causa="servidor" onReintentar={() => {}} />
    </Marco>
    <Marco titulo="3. Vacío">
      <EstadoVacio
        icono={Utensils}
        titulo="Todavía no hay comidas"
        ayuda="Las que guardes acá se registran después con un toque."
        accion={<Button>Crear comida</Button>}
      />
    </Marco>
    <Marco titulo="4. Datos">
      <ListItem headline="Tostadas con queso" supporting="2 unidades" />
      <ListItem headline="Milanesa con ensalada" supporting="1 plato" />
    </Marco>
  </Columna>
)

/** Lo que cambia entre causas es qué puede hacer la persona. */
export const CausasDeError: Story = () => {
  const causas: CausaError[] = [
    'sin-conexion',
    'servidor',
    'sin-permiso',
    'no-existe',
    'desconocida',
  ]
  return (
    <Columna>
      {causas.map((causa) => (
        <Marco key={causa} titulo={causa}>
          <EstadoError causa={causa} onReintentar={() => {}} />
        </Marco>
      ))}
    </Columna>
  )
}

export const VacioSinAccion: Story = () => (
  <Columna>
    <Marco titulo="Una búsqueda sin resultados">
      <EstadoVacio icono={Search} titulo="Sin resultados para «quinoto»" />
    </Marco>
  </Columna>
)
