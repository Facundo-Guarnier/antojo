import { lazy, Suspense } from 'react'

/** Casi nadie la ve: no va en el arranque. Si no se pudo bajar, la pantalla sigue sirviendo para lo suyo. */
const Seccion = lazy(() =>
  import('@/paginas/ajustes/MisDatosSinConsentimiento')
    .then((m) => ({ default: m.MisDatosSinConsentimiento }))
    .catch(() => ({ default: NoSePudoBajar }))
)

function NoSePudoBajar() {
  return (
    <p className="text-m3-body-sm text-on-surface-variant">
      Si ya habías cargado datos, recargá la página para poder exportarlos o borrarlos.
    </p>
  )
}

export function MisDatosEnDiferido() {
  return (
    <Suspense fallback={null}>
      <Seccion />
    </Suspense>
  )
}
