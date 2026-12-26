-- Feature flags con fuente RUNTIME. Borrador: ⊥ aplicar sin leerlo.
--
-- 🔴 Por que ⊥ alcanza con una var `VITE_`:
--    Medido en el piloto (2026-09-06): el valor de un `VITE_*` queda **literal en el bundle**
--    (`grep` del ref de Supabase en `dist/assets/index-*.js` lo encuentra). ∴ apagar una feature
--    con un `VITE_` exige **build + deploy** — que es exactamente lo que un kill switch existe
--    para evitar. Como patron `VITE_` sirve para decidir en BUILD, ⊥ para apagar en caliente.
--
-- ⚠️ Y por eso esta tabla ⊥ puede parecerse a `app_settings`: esa es POR USUARIO. Un kill switch
--    es GLOBAL, y ! poder leerlo alguien **sin sesion** (si la feature rota esta en el login, un
--    flag que solo ven los `authenticated` ⊥ sirve para nada).

create table if not exists public.feature_flags (
  clave        text primary key,
  activa       boolean not null default false,
  descripcion  text not null,
  actualizado  timestamptz not null default now()
);

comment on table public.feature_flags is
  'Kill switch global. Se lee en runtime ∴ apagar algo ⊥ pide build ni deploy.';

alter table public.feature_flags enable row level security;

-- 🔴 Lectura para `anon` A PROPOSITO, y ! entenderse antes de copiar esto:
-- el contenido de esta tabla es PUBLICO. Un flag ⊥ puede ocultar nada con implicancia de
-- seguridad — quien abra DevTools ve la lista entera de features y su estado. Sirve para
-- APAGAR algo roto, ⊥ para esconder algo secreto. Lo que decide permisos es RLS, ⊥ un flag.
create policy "cualquiera lee los flags"
  on public.feature_flags for select
  to anon, authenticated
  using (true);

-- ⊥ hay policy de escritura: se cambian desde el panel de Supabase o con `service_role`.
-- Un flag que la app puede escribir ⊥ es un kill switch, es un bug esperando.

create index if not exists feature_flags_activa_idx on public.feature_flags (activa);
