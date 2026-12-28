# SPEC — Antojo

> Estado vivo del proyecto: objetivo, restricciones, interfaces, invariantes globales.
> Mutador único: skill `cavekit-spec`. Gramática: `.claude/skills/cavekit-spec-encoding/SKILL.md`.
> Símbolos: → becomes · ∀ todo · ∃ existe · ! debe · ? opcional · ⊥ nunca/prohibido · ∈/∉ in/not in · ≤/≥ · & y · | o · § sección.

## §G GOAL
Planificar comidas, registrar lo comido con un toque y ver con qué sensaciones coincide. Alcance: `plans/PRIMERA-VERSION-2026-12.md`.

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
- Escritura de lo comido: RPC `registrar_comida` | `guardar_comida`. Borrado total: `borrar_mis_datos`.
- Sin lectura de datos de GuarNote.

## §V INVARIANTS
- V1: ∀ tabla con datos de usuario → RLS por dueño ∧ `has_app_access`, lecturas incluidas.
- V2: cuenta con 2FA activo → sesión `aal2` obligatoria. Cuenta sin 2FA entra con contraseña.
- V3: nutriente desconocido = NULL. ⊥ 0. Total con algún NULL → marcado parcial.
- V4: registro de lo comido guarda copia de sus nutrientes. Cambiar alimento|receta ⊥ altera registros previos.
- V5: día lógico corta 04:00 hora local, en una sola función.
- V6: promedios & comparaciones: solo días marcados completos.
- V7: nutrientes salen de la tabla & código. IA solo interpreta texto → propuesta que el usuario confirma.
- V8: sugerencia ∈ `docs/evidencia.md`. ⊥ causalidad en textos.
- V9: datos íntimos ⊥ en logs, errores ni analítica.
- V10: borrar = borrado físico.
- V11: crear|modificar dato personal → consentimiento vigente (`consintio()`), salvo `preferencias`. Borrar ⊥ lo exige.
- V12: `registros.id` lo genera el cliente. Reintento ⊥ duplica & ⊥ pisa.
- V13: «comida» se deduce de `registros.plan_id` (único). `plan` solo guarda `salteada`. Día pasado sin respuesta = sin registrar, ⊥ salteada.
- V14: evento fuera de su pantalla → marca neutra. ⊥ tipo, nombre ni criterios en Hoy, Semana, URL ni título.
- V15: catálogo: SQL generado desde `tools/catalogo/`, ⊥ a mano. Dudoso → `sin_revisar`.
