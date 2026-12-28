/**
 * De dónde sale y dónde se guarda el consentimiento de la cuenta con sesión. Es lo único que `Puertas` necesita saber:
 * la implementación va en `src/datos/` y se pasa en `src/App.tsx`.
 */
export interface FuenteDeConsentimiento {
  /** `true` si ya dio el de `VERSION_DEL_CONSENTIMIENTO`. Si no se pudo averiguar, tira: nunca devuelve `false` por un error. */
  leer: () => Promise<boolean>
  /** Lo guarda. Si no se pudo, tira. */
  aceptar: () => Promise<void>
}

/**
 * La versión del texto de `PantallaConsentimiento`. Se guarda con el consentimiento y sube si cambia lo que se acepta:
 * quien aceptó una anterior lo vuelve a ver. Es la misma que `antojo.consentimiento_version_vigente()`: suben juntas.
 */
export const VERSION_DEL_CONSENTIMIENTO = 2
