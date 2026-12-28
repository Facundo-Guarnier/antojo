import { ChartNoAxesColumn, Download, Eye, Send, Stethoscope, type LucideIcon } from 'lucide-react'

const PUNTOS: { icono: LucideIcon; titulo: string; texto: string }[] = [
  {
    icono: Eye,
    titulo: 'Quien administra la base puede leer todo',
    texto:
      'Tus datos no están cifrados frente a esa persona. El resto de quienes usan Antojo no los ve.',
  },
  {
    icono: Download,
    titulo: 'Los podés exportar y borrar',
    texto: 'Cuando quieras. Lo que borrás se elimina de verdad, no queda oculto.',
  },
  {
    icono: Send,
    titulo: 'La carga por texto usa una IA externa, y es opcional',
    texto:
      'Solo si la usás, lo que escribís ahí se manda al proveedor de IA que configuraste, con tu clave. Antojo no guarda ese texto.',
  },
  {
    icono: ChartNoAxesColumn,
    titulo: 'Sin analítica de terceros',
    texto: 'Ningún servicio externo mide cómo usás la app.',
  },
  {
    icono: Stethoscope,
    titulo: 'No es consejo médico',
    texto:
      'Antojo muestra coincidencias, no causas. Ante una duda de salud, consultá a un profesional.',
  },
]

/** Qué pasa con los datos. Es el mismo texto antes de aceptar y en Ajustes: si cambia, sube la versión del consentimiento. */
export function PuntosDePrivacidad() {
  return (
    <ul className="flex flex-col gap-4">
      {PUNTOS.map(({ icono: Icono, titulo, texto }) => (
        <li key={titulo} className="flex gap-3">
          <Icono aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
          <div>
            <p className="text-m3-title-sm text-on-surface">{titulo}</p>
            <p className="text-m3-body-md text-on-surface-variant">{texto}</p>
          </div>
        </li>
      ))}
    </ul>
  )
}
