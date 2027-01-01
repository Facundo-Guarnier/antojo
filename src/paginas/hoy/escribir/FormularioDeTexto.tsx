import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/circular-progress'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import type { Alimento } from '@/datos/alimentos'
import {
  ErrorDeIA,
  LARGO_DEL_TEXTO,
  nombreDelProveedor,
  seArreglaEnAjustes,
  type ModeloIA,
} from '@/datos/ia'
import { tomarElFocoSuelto } from '@/paginas/hoy/escribir/tomarElFocoSuelto'
import type { CargaEscrita } from '@/paginas/hoy/escribir/useCargaEscrita'

interface Props {
  carga: CargaEscrita
  modelo: ModeloIA
  alimentos: Alimento[]
  onIrAAjustes: () => void
}

export function FormularioDeTexto({ carga, modelo, alimentos, onIrAAjustes }: Props) {
  const id = useId()
  const campo = useRef<HTMLTextAreaElement>(null)
  const [vacio, setVacio] = useState(false)
  const { texto, interpretando, error, sinNada } = carga
  const largo = texto.trim().length
  const problema =
    largo > LARGO_DEL_TEXTO
      ? `Entran hasta ${LARGO_DEL_TEXTO} letras y hay ${largo}.`
      : vacio && largo === 0
        ? 'Escribí qué comiste.'
        : null

  // Después de «Cambiar el texto», que ya no está.
  useEffect(() => tomarElFocoSuelto(campo.current), [])

  function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (interpretando) return
    if (largo === 0 || largo > LARGO_DEL_TEXTO) {
      setVacio(true)
      campo.current?.focus()
      return
    }
    // El que se muestra, aunque en otro dispositivo se haya elegido otro: no va a un proveedor que no se dijo.
    void carga.interpretar(alimentos, modelo.id)
  }

  return (
    <form noValidate className="flex flex-col gap-4" onSubmit={enviar}>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={id}>Qué comiste</Label>
        <Textarea
          ref={campo}
          id={id}
          className="min-h-28"
          placeholder="Dos huevos duros y un plato de arroz"
          value={texto}
          readOnly={interpretando}
          aria-invalid={problema !== null}
          aria-describedby={`${id}-apoyo`}
          onChange={(e) => carga.escribir(e.target.value)}
        />
        <p
          id={`${id}-apoyo`}
          aria-live="polite"
          className={`text-m3-body-sm wrap-anywhere ${problema ? 'text-error' : 'text-on-surface-variant'}`}
        >
          {problema ??
            `Se manda a ${nombreDelProveedor(modelo.proveedor)}, con tu clave. Antojo no guarda este texto.`}
        </p>
      </div>
      {error ? (
        <Alert>
          <AlertDescription>
            <p>
              {error instanceof ErrorDeIA ? error.message : 'No se pudo interpretar.'} Lo que
              escribiste sigue acá.
            </p>
            {seArreglaEnAjustes(error) ? (
              <Button
                type="button"
                variant="text"
                size="lg"
                className="-ml-4 px-4"
                onClick={onIrAAjustes}
              >
                Ir a Ajustes
              </Button>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}
      {sinNada ? (
        <Alert>
          <AlertDescription>
            No encontramos ninguna comida en ese texto. Probá decirlo de otra forma.
          </AlertDescription>
        </Alert>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        {interpretando ? (
          <Button
            type="button"
            variant="text"
            size="lg"
            onClick={() => {
              carga.cancelar()
              campo.current?.focus()
            }}
          >
            Cancelar
          </Button>
        ) : carga.entendidos.length > 0 ? (
          <Button type="button" variant="text" size="lg" onClick={carga.verLoEntendido}>
            Volver a lo entendido
          </Button>
        ) : null}
        {/* Ocupado y no deshabilitado: así no pierde el foco. */}
        <Button type="submit" size="lg" aria-disabled={interpretando}>
          {interpretando ? <Spinner /> : null}
          {interpretando ? 'Interpretando…' : 'Interpretar'}
        </Button>
      </div>
    </form>
  )
}
