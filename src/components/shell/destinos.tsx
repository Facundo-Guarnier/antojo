import { CalendarDays, ClipboardList, Settings, Utensils } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { DestinoShell } from '@/components/app-shell'

/** Los destinos de la navegación principal. Son cuatro: en el teléfono van en la barra inferior, con la cuenta en «Más». */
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
      id: 'semana',
      etiqueta: 'Semana',
      icono: <ClipboardList aria-hidden="true" />,
      // Los eventos cuelgan de la semana.
      activo: en('/semana') || en('/eventos'),
      enlace: <Link to="/semana" />,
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
