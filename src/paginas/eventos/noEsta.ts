import { ErrorDeDatos } from '@/datos/cliente'

/** No hay uno propio con ese id, o la dirección no trae un id. */
export const noEsta = (error: unknown) =>
  error instanceof ErrorDeDatos &&
  (error.motivo === 'no_existe' || error.motivo === 'dato_invalido')
