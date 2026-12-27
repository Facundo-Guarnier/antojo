import { CalendarDays, Settings, Utensils } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { DestinoShell } from '@/components/app-shell'

/** Los destinos de la navegación principal. Son tres: en el teléfono van en la barra inferior. */
export function destinosPara(pathname: string): DestinoShell[] {
  const en = (ruta: string) => pathname === ruta || pathname.startsWith(`${ruta}/`)
  return [
    {
      id: 'hoy',
      etiqueta: 'Hoy',
      icono: <CalendarDays aria-hidden="true" />,
      activo: pathname === '/',
      enlace: <Link to="/" />,
    },
    {
      id: 'comidas',
      etiqueta: 'Comidas',
      icono: <Utensils aria-hidden="true" />,
      activo: en('/comidas'),
      enlace: <Link to="/comidas" />,
    },
    {
      id: 'ajustes',
      etiqueta: 'Ajustes',
      icono: <Settings aria-hidden="true" />,
      activo: en('/ajustes'),
      enlace: <Link to="/ajustes" />,
    },
  ]
}
