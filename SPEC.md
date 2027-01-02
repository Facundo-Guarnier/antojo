# SPEC — Antojo

> Estado vivo del proyecto: objetivo, restricciones, interfaces, invariantes globales.
> Mutador único: skill `cavekit-spec`. Gramática: `.claude/skills/cavekit-spec-encoding/SKILL.md`.
> Símbolos: → becomes · ∀ todo · ∃ existe · ! debe · ? opcional · ⊥ nunca/prohibido · ∈/∉ in/not in · ≤/≥ · & y · | o · § sección.

## §G GOAL
Planificar comidas, cocinar & comprar lo planeado, registrar lo comido con un toque y ver con qué sensaciones coincide. Alcance: `plans/PRIMERA-VERSION-2026-12.md`.

## §C CONSTRAINTS
- Stack: React 19 + Vite + Tailwind 4 + registro de UI del hub (shadcn/Radix, lucide) + Supabase. Tema: `docs/diseno.md`.
- Mobile-first, bottom nav mobile / sidebar desktop. Modo claro|oscuro: `docs/diseno.md`.
- Permisos doble capa: UI (gating) ∧ BD (RLS).
- Fechas: solo `src/lib/fechas.ts`. ⊥ `new Date(string)` directo.
- Filtros: query BD por URL params. ⊥ filtrar solo en frontend.
- DDL: solo skill `db-new-migrations`. ⊥ edición directa BD.
- Edge Functions: nombres descriptivos sin prefijo proyecto; cross-project `core-`|`shared-`.

## §I INTERFACES
- Sesión: Guarnold ID (`id.guarnold.com.ar`), acceso `plataforma.has_app_access('antojo')`.
- BD: esquema `antojo` en Guarnold Main. Tablas, permisos & RPC: `docs/dominio.md`.
- Etapa 3 (en desarrollo, sin pasar a `main`): tablas `tandas`, `tanda_items`, `listas` & `lista_items`; RPC `cocinar` & `armar_lista`; errores `comida_no_disponible` | `tanda_no_disponible` | `sin_porciones` | `porciones_invalidas` | `app_desactualizada`.
- Web instalable: `public/manifest.webmanifest` & `public/sw.js`.
- Escritura de lo comido: alta → RPC `registrar_comida`; cambiar ítems, calorías | nombre de una estimación → `reemplazar_registro`; nombre, momento, hora | tamaño → update de `registros`; borrar uno → delete.
- Habituales & recetas: RPC `guardar_comida`. Borrado total: `borrar_mis_datos`.
- IA: tablas `claves_ia` & `modelos_ia`, RPC `elegir_modelo_ia`. Edge functions `guardar-clave-ia` | `probar-modelo-ia` | `interpretar-comida`. Campos, límites & errores: `docs/dominio.md`.
- Secreto de las functions: `ANTOJO_CLAVE_MAESTRA_IA` (`docs/publicacion.md`). Orígenes permitidos: en el código, `supabase/functions/_shared/entorno.ts`.
- Sin lectura de datos de GuarNote.

## §V INVARIANTS
- V1: ∀ tabla con datos de usuario → RLS por dueño ∧ `has_app_access`, lecturas incluidas.
- V2: cuenta con 2FA activo → sesión `aal2` obligatoria. Cuenta sin 2FA entra con contraseña.
- V3: nutriente desconocido = NULL. ⊥ 0. Total con algún NULL → marcado parcial.
- V4: registro de lo comido guarda copia de sus nutrientes. Cambiar alimento|receta ⊥ altera registros previos.
- V5: día lógico corta 04:00 hora local; una función por lado (`antojo.dia_logico()` en la base, `diaLogico()` en `src/lib/dia.ts`) & mismo resultado.
- V6: promedios & comparaciones: solo días marcados completos.
- V7: nutrientes salen de la tabla & código. IA solo interpreta texto → propuesta que el usuario confirma.
- V8: sugerencia ∈ `docs/evidencia.md`. ⊥ causalidad en textos.
- V9: datos íntimos ⊥ en logs, errores ni analítica.
- V10: borrar = borrado físico.
- V11: crear|modificar dato personal → consentimiento vigente (`consintio()`), salvo `preferencias`. Borrar ⊥ lo exige.
- V12: `registros.id` lo genera el cliente. Reintento ⊥ duplica & ⊥ pisa.
- V13: «comida» se deduce de `registros.plan_id` (único). `plan` solo guarda `salteada`. Día pasado sin respuesta = sin registrar, ⊥ salteada.
- V14: evento fuera de su pantalla → marca neutra. ⊥ tipo, nombre ni criterios en Hoy, Semana, URL ni título.
- V15: catálogo: SQL generado desde `tools/catalogo/`, ⊥ a mano. Dudoso → `sin_revisar`. Baja → archivada, ⊥ borrada & ⊥ visible en «Archivados».
- V16: clave de IA: cifrada en el server (AES-GCM, atada a dueño & proveedor). ⊥ vuelve al cliente, logs, export ni caché de react-query. Pantalla: solo últimos 4.
- V17: al proveedor de IA van solo el texto escrito & el catálogo común. ⊥ alimentos propios, registros ni cuenta. Sin acceso|2FA|consentimiento → ⊥ sale nada.
- V18: respuesta de la IA → índice válido del catálogo | null. ⊥ texto del modelo ni nutrientes. Registrar solo tras confirmar.
- V19: edge functions con JWT del usuario, ⊥ `service_role`. Identidad desde Auth, ⊥ desde el body.
- V20: `VERSION_DEL_CONSENTIMIENTO` = `consentimiento_version_vigente()`: suben juntas.
- V21: pedido de interpretar lleva `modelo_id` del modelo en pantalla. ⊥ otro proveedor en silencio.
- V22: lo que la IA mandó & no entra|llegó cortado → aviso | error. ⊥ pérdida callada de ítems.
- V23: porción = ingredientes / (`rinde` ?? 1). `rinde` → receta.
- V24: tanda guarda copia de sus ingredientes & nutrientes. «Quedan» se calcula, ⊥ se guarda. La base ⊥ deja registrar más porciones que las que hay. Reservadas se muestran & ⊥ bloquean.
- V25: registro de una tanda → ítems puestos por la base.
- V26: lista: receta planeada → comprada entera. Rearmar ⊥ pierde a mano, ni tachado si los días se pisan; quitado & corregido valen mientras el plan lo pida. Solo `nueva` empieza de cero.
- V27: cocido sin equivalencia → «peso ya cocido», ⊥ factor inventado. `compra_*` solo en el catálogo común.
- V28: en el dispositivo se guarda solo la lista & sus cambios sin subir. Cerrar sesión | otra cuenta | retirar consentimiento | borrar todo → se borra. Sesión vencida → ⊥ se muestra.
- V29: cambio de lista sin conexión: idempotente, en orden & solo con su cuenta.
- V30: service worker ⊥ guarda respuestas de otro origen (base, sesión). Versión nueva → aplica cuando la persona toca «Actualizar».
