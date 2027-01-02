import { apagarPreview, asegurarPreview, compilar } from './servidor'

/** Compila siempre: una carpeta de otra corrida probaría otro código. Devuelve cómo apagarlo. */
export default async function preparar() {
  await apagarPreview()
  compilar()
  await asegurarPreview()
  return apagarPreview
}
