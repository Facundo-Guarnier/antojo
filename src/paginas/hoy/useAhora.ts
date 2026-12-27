import { useEffect, useState } from 'react'

const CADA_CUANTO = 30_000

/** La hora actual, al día mientras la app queda abierta: también al volver a ella, porque en segundo plano el reloj se frena. */
export function useAhora(): Date {
  const [ahora, setAhora] = useState(() => new Date())
  useEffect(() => {
    const mirar = () => setAhora(new Date())
    const reloj = setInterval(mirar, CADA_CUANTO)
    document.addEventListener('visibilitychange', mirar)
    window.addEventListener('focus', mirar)
    return () => {
      clearInterval(reloj)
      document.removeEventListener('visibilitychange', mirar)
      window.removeEventListener('focus', mirar)
    }
  }, [])
  return ahora
}
