import { escribirGramos } from '@/components/alimentos/cantidades'
import { CardSeccion } from '@/components/card-seccion'
import type { Comida, Ingrediente } from '@/datos/comidas'
import { aporte, sumarAportes } from '@/lib/nutricion'
import { escribirNumero } from '@/paginas/cocina/porciones'
import { TotalDeLaReceta } from '@/paginas/comidas/recetas/TotalDeLaReceta'
import { useOcultarNumeros } from '@/paginas/comidas/useOcultarNumeros'

/** «2 × unidad (100 g)», «150 g» */
function escribirMedida({ cantidad, gramos, porcion }: Ingrediente): string {
  if (!porcion) return escribirGramos(gramos)
  const medida =
    cantidad === 1 ? `1 ${porcion.nombre}` : `${escribirNumero(cantidad)} × ${porcion.nombre}`
  return `${medida} (${escribirGramos(gramos)})`
}

/** Una receta para leer mientras se cocina: letra grande, y nada que se pueda cambiar sin querer. */
export function VistaDeReceta({ receta }: { receta: Comida }) {
  const { ingredientes, preparacion, rinde } = receta
  const ocultarNumeros = useOcultarNumeros()
  return (
    <div className="flex flex-col gap-4">
      <CardSeccion titulo="Ingredientes">
        <ul className="divide-y divide-outline-variant">
          {ingredientes.map((i) => (
            <li
              key={i.id}
              className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 py-2 text-m3-body-lg"
            >
              <span className="min-w-0 wrap-break-word">{i.alimento.nombre}</span>
              {/* Cuánto poner no es un número nutricional: se ve siempre. */}
              <span className="ml-auto text-right">{escribirMedida(i)}</span>
            </li>
          ))}
        </ul>
      </CardSeccion>
      <CardSeccion titulo="Preparación">
        {preparacion ? (
          <p className="text-m3-body-lg wrap-break-word whitespace-pre-wrap">{preparacion}</p>
        ) : (
          <p className="text-m3-body-md text-on-surface-variant">
            No la anotaste. Podés sumarla con «Editar».
          </p>
        )}
      </CardSeccion>
      {ocultarNumeros ? null : (
        <TotalDeLaReceta
          totales={sumarAportes(ingredientes.map((i) => aporte(i.alimento, i.gramos)))}
          rinde={rinde ?? 1}
        />
      )}
    </div>
  )
}
