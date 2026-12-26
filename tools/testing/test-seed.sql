-- Shared, READ-ONLY test seed. Loaded ONCE after `supabase db reset` (testing-strategy.md §2).
-- No test mutates this — it's the stable ground every test stands on.
-- One user per role + minimal reference data. Fixed UUIDs so tests can reference them
-- (must match the USERS map in tools/testing/integration-setup.ts).
--
-- [FILL PER PROJECT] — align to THIS project's auth model + PBAC/reference tables.
-- Everything below is a skeleton showing the shape, ⊥ a working seed.

begin;

-- 0) Table-level GRANTs — REQUIRED, do this FIRST.
--    The managed Supabase platform applies these to `authenticated`/`anon` OUTSIDE the repo, once,
--    at project creation. `db reset` only replays repo migrations, so a fresh local DB has ZERO
--    table-level grants → every query fails `permission denied for table X` BEFORE RLS ever runs
--    (a false negative for the wrong reason). This does ⊥ weaken what you're testing: GRANT is
--    table-level ("can you touch it"), RLS is row-level ("which rows") — reseeding it makes the
--    ephemeral DB match prod MORE, not less. See testing-strategy.md §2.
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
-- [FILL PER PROJECT] if `anon` reads anything (e.g. public marketing pages), grant it too:
-- grant select on <public tables> to anon;

-- 1) Auth users — one per role you need to exercise. Fixed UUIDs.
--    In Supabase local you can insert into auth.users directly; set a known dev password hash,
--    or create them via the admin API in a global setup instead.
insert into auth.users (id, email, encrypted_password, email_confirmed_at, aud, role)
values
  ('00000000-0000-0000-0000-000000000001', 'admin@test.local',       crypt('test1234', gen_salt('bf')), now(), 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-000000000002', 'operador@test.local',    crypt('test1234', gen_salt('bf')), now(), 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-000000000003', 'restringido@test.local', crypt('test1234', gen_salt('bf')), now(), 'authenticated', 'authenticated')
on conflict (id) do nothing;

-- 2) Profiles / role assignments — per your PBAC tables (roles, role_permissions, user_roles).
--    [FILL] e.g.:
-- insert into public.user_roles (user_id, role_id) values
--   ('00000000-0000-0000-0000-000000000001', (select id from public.roles where name = 'ADMIN'))
-- on conflict do nothing;

-- 3) Minimal reference/domain rows the tests read (⊥ a prod dump — deterministic & tiny).
--    [FILL] e.g. one zona, one cliente, one pedido with a known id.

commit;
