# tools/testing — the standard test setup (templates)

Turnkey templates so a project can DROP IN the testing standard instead of starting blank.
The **why/how doctrine** lives in `guarnold-hub/base-proyectos/docs/guides/testing-strategy.md` (hub guide); these are the ready-to-copy files.

Environment reality: **the only cloud environment is `prod`, ⊥ a shared test env** → dev and tests run against the **ephemeral local Supabase** (`supa start` locally, `supabase start` in CI). ⊥ prod writes. See the guide §0.

## Files here

| File | Copy to | What it is |
|---|---|---|
| `integration-setup.ts` | `src/test/` | Glue for RLS/PBAC integration tests. Exports: `asUser(role)` / `asAnon()` / `resetTables(...)` (Pattern B, supabase-js) + `withRollback(sub, fn)` (Pattern A, SQL+ROLLBACK) + `mintJwt(sub)` + `closeDb()` + the `USERS` & `SEED` maps. |
| `vitest.integration.config.ts` | project root | Separate Vitest config for `*.integration.test.ts` (serial, node env, needs the DB up). |
| `harness.test.ts` | `tests/integration/` — ! rename to `harness.integration.test.ts` | **Tests that verify the HARNESS, ⊥ a feature.** Includes the one that catches the false green: the local CLI hands out an ADMIN connection that ⊥ evaluates RLS, so a suite built on it passes while asserting nothing. |
| `insertar-a-nombre-de-otro.test.ts` | `tests/rls/` | Fija que un cliente **⊥ puede crear filas a nombre de otro usuario** aunque escriba el `user_id`. Ver abajo: lo que lo hace verdad ⊥ está escrito en el repo. |
| `test-seed.sql` | `supabase/seed/` | Shared READ-ONLY seed: one user per role + minimal reference rows. Loaded once after `db reset`. |
| `ci-test.yml` | `.github/workflows/test.yml` | Full CI net vs ephemeral Supabase: typecheck + unit + integration + declarative E2E. |
| `../e2e/playwright.config.ts` | project root | Declarative E2E suite (Mode B). |
| `../e2e/live-browser.mjs` + `live-step.mjs` | `e2e/` | Interactive exploration harness (Mode A). See `guarnold-hub/base-proyectos/docs/guides/browser-exploration-harness.md` (hub guide). |

## `WITH CHECK` ausente ⊥ significa "sin chequeo al escribir"

The client writes `user_id` on every insert — it takes it from the session, but **the client is the
one writing it**. Any static analyzer flags that (`supabase-client-owned-authz-field`) and it's
right in general: if the DB trusted that value, anyone could plant rows in someone else's account.

Before suppressing that warning, check what your policies actually say. The common shape:

```sql
CREATE POLICY "Users can manage their own X" ON schema.X
FOR ALL USING (auth.uid() = user_id);          -- ⊥ WITH CHECK
```

Read quickly, that looks like **reads are filtered and writes are ⊥ checked**. Postgres, when
`WITH CHECK` is omitted, **reuses `USING` as the write check** ∴ the foreign insert is rejected.

That's the whole safety of the pattern, and it lives in Postgres's semantics — ⊥ in your repo,
⊥ in the migration, ⊥ in a comment. Somebody "cleaning up" the policy into `FOR SELECT USING (…)`
plus a separate insert policy, or adding `WITH CHECK (true)`, opens it silently.

∴ copy `insertar-a-nombre-de-otro.test.ts`: it asserts the rejection **and** that the same client
can insert its own row (without that second half, "it failed" ⊥ distinguish a policy from a typo).
Verified with a mutant: `ALTER POLICY … WITH CHECK (true)` makes it go red.

## Install (once per project)

```bash
npm i -D @playwright/test postgres jose
npx playwright install chromium
# Supabase CLI must be available (the app already uses Supabase).
```

## package.json scripts to add

```jsonc
{
  "scripts": {
    "test": "vitest run",                                           // unit (see exclude below)
    "test:integration": "vitest run --config vitest.integration.config.ts",
    "e2e": "playwright test",                                       // declarative suite (Mode B)
    "test:db": "supa start && supa db reset --no-seed && psql \"$SUPABASE_DB_URL\" -f supabase/seed/test-seed.sql"
  }
}
```

! In the **unit** Vitest config, EXCLUDE integration files so `npm test` stays DB-free & fast:
```ts
test: { exclude: ["**/node_modules/**", "**/*.integration.test.ts", "e2e/**"] }
```

## The two testing mechanisms (testing-strategy.md §3)

- **Pattern A — `withRollback`** (DB-level): SQL impersonation in one `BEGIN…ROLLBACK`. For policies, RPCs, triggers, computed columns, cascades. Fast, self-cleaning. ! It `SET LOCAL ROLE authenticated` on purpose: the CLI only gives a raw ADMIN DB connection (a DBA socket, ⊥ an app identity) that doesn't run RLS, so the harness must DROP to a real user role to exercise the SAME policies the app hits. This is a harness mechanic — **the app has NO bypass for anyone** (auth = PBAC via `has_permission`; superadmin = extra permissions only, never special-cased). See `pbac.md`.
- **Pattern B — `asUser`** (app-path): a supabase-js client through PostgREST, exactly like the app. For multi-request / async flows. Reset touched tables with `resetTables(...)` in `afterEach` (each PostgREST request is its own tx → ⊥ rollback-able).

Rule: assert a DB **rule** → Pattern A. Assert the app's real **access path** → Pattern B.

## Per-project checklist

- [ ] `supabase/migrations/` present (schema replays from them) + `supabase/seed/test-seed.sql` filled.
- [ ] `integration-setup.ts` `USERS` map matches the seeded UUIDs.
- [ ] `.gitignore` has `e2e/.live/`, `e2e/.auth/`, `playwright-report/`, `test-results/` (the profile & auth state carry a real Supabase token — never commit).
- [ ] Unit config excludes `*.integration.test.ts`.
- [ ] Highest-ROI FIRST: integration tests for the security invariants that today have zero coverage (RLS/PBAC boundary — `pbac.md`), ⊥ chase coverage %.
- [ ] Every agent browser exploration (Mode A) that finds something ends in a committed test (§5 of the guide).
