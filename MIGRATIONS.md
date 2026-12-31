# SQL Migrations — convention (NON-NEGOTIABLE)

## Name

⚠️ **You ⊥ write the timestamp. The promotion script assigns it.**

| Stage | Path | Who names it |
|---|---|---|
| Draft (⊥ promoted) | `supabase/migrations-draft/<desc>.sql` | you — **`<desc>` only** |
| Promoted | `supabase/migrations/<version>_<desc>.sql` | `tools/deploy/promover-migracion.mjs` (UTC now) |

`<desc>`: snake_case, starts w/ a letter, short and descriptive — `add_earning_criteria`,
`fix_rls_projects`. ⊥ `add_column.sql` (says nothing) · ⊥ `2026-07-06-add-earning` (⊥ snake_case) ·
⊥ any timestamp you typed.

**Why the script owns the timestamp:** a hand-written one is a guess about ordering. Two migrations
authored the same minute, or a machine w/ a skewed clock, and the applied order ⊥ the filename
order — which only shows up when someone rebuilds the DB from scratch, months later.

The filename in `migrations/` **IS** the real `version`. ⊥ rename it.

## One road to the cloud

An agent ⊥ writes to the cloud: ⊥ `apply_migration` against any cloud project. **Prod is read-only through the MCP**; dev and tests run in Docker on the server.

| Step | How |
|---|---|
| Dev and tests | la base compartida de `../guarnold-id` (`npm run db:compartido` allá); Antojo ⊥ tiene stack propio |
| Probar un borrador | `node tools/scripts/probar-borrador.mjs <desc>` (base descartable, abajo) |
| Draft → `migrations/` | `node tools/deploy/promover-migracion.mjs <desc>`: UTC now, always after the latest local |
| Reaches prod | **CI on merge to `main`** (`desplegar-supabase.yml`) |

«Filename = real version»: the CI records the file's own version. It applies **in filename order**,
and stops when a pending one is older than what's applied — e.g. two branches promoting in the wrong
order. 🔗 `guarnold-hub/base-proyectos/docs/guides/despliegue-supabase.md` (del hub).

⚠️ No `BEGIN`/`COMMIT` in the file on the CI road: file + record go in ONE transaction.

## Idempotency & safety
- Idempotent patterns always:
  - `CREATE TABLE IF NOT EXISTS ...`
  - `ALTER TABLE ... ADD COLUMN IF NOT EXISTS ...`
  - `CREATE OR REPLACE FUNCTION ...`
  - `DO $$ BEGIN IF NOT EXISTS (...) THEN ... END IF; END $$;`
  - **POLICY / TRIGGER / TYPE**: Postgres ⊥ accepts `IF NOT EXISTS` on these ∴ the only
    idempotent forms are a `DROP ... IF EXISTS` of the SAME name right before, or a `DO`
    block checking `pg_policies` / `pg_trigger` / `pg_type`. The wrapper (2.2.0+) rejects
    the rest **by name** — dropping a DIFFERENT policy ⊥ count.
  - `DROP ... IF EXISTS ...`
- New table → ! `ALTER TABLE public.<t> ENABLE ROW LEVEL SECURITY;`
- ⊥ modify reserved schemas: `auth`, `storage`, `realtime`, `supabase_functions`, `vault`. (OK: `auth.uid()`/`auth.role()` inside RLS policies.)
- ⊥ time-dependent CHECK constraints; use validation triggers.
- ⊥ edit existing migrations → always new one.

## Replayable from scratch (⊥ the same as idempotent)

Two DIFFERENT properties. **Idempotent** = running it twice ⊥ break. **Replayable** = a DB built from zero, applying every migration in order, ends up correct. A migration can be perfectly idempotent and still make from-scratch builds impossible.

The killer pattern: **migration A seeds rows without explicit ids** (`gen_random_uuid()`), **migration B hardcodes the ids those rows got in dev/prod**. In dev/prod B ran once against existing rows and passed. On a fresh DB the ids are different → B matches 0 rows → if B verifies with `RAISE EXCEPTION`, **every from-scratch build aborts forever**. ⊥ fixable by configuration; it's baked into the history.

Rules:
- A migration that **seeds rows other migrations will reference** → give them **deterministic ids** (fixed literal uuid, | derive from a natural key). ⊥ `gen_random_uuid()` for anchor rows.
- A migration that **targets seeded rows** → find them by **natural key** (`lower(business_name)`, a code, a slug), ⊥ by an id copied out of dev.
- Verification blocks: guard the change, ⊥ the environment. `RAISE EXCEPTION` on "expected 3, found 0" is right in prod and fatal on a fresh DB — prefer a guard that ⊥ abort when the target rows simply ⊥ exist yet.
- Data-only migrations (no DDL) are the usual offenders, and also the cheapest to **skip** in a test bootstrap (see `guarnold-hub/base-proyectos/docs/guides/testing-strategy.md` §2, hub guide): a test DB gets its data from `test-seed.sql`, ⊥ from prod data corrections.

When an EXISTING migration turns out ⊥ replayable: **⊥ edit it** (tasks & migrations are immutable — that's the whole point). Skip it in the bootstrap script, with the reason logged, and write the forward-looking rule so the next one ⊥ repeat it.

## The dev→prod gap (you only ever see dev)

An agent has dev and nothing else. A migration is the ONE artifact that crosses to prod, where it runs **once, unattended, against rows nobody reviewed**. Two failures come out of that — ⊥ the same as the from-scratch one above:

**1. Local ids that ⊥ exist in prod.** `UPDATE ... WHERE id_cliente = '3f2a...'` passes in dev because you read that uuid off your own DB. In prod that row has a different id → the statement matches **0 rows and reports success**. A silent no-op is worse than an error: the migration is marked applied and the fix never happened.
- → target by **natural key** (`lower(nombre_cliente)`, a `codigo`, a slug), ⊥ by an id you can see.
- → no id and no natural key ∴ you cannot identify the row from dev ∴ it ⊥ a migration. Raise it (below).

**2. Migrations that EDIT already-loaded data.** DDL replays safely; an `UPDATE`/`DELETE` over existing rows ⊥. Prod's rows ⊥ dev's: different count, different states, rows dev never had. For a data-fix migration:
- Header it `-- data-fix: <what it corrects & why>` so the next agent ⊥ read it as schema work.
- Converge, ⊥ apply a delta. `SET saldo = saldo - 100` is wrong twice if it ever re-runs.
- ⊥ `RAISE EXCEPTION` on a row count. "expected 3, found 0" is right in dev and aborts prod's whole deploy — or blocks a fresh build forever.
- Scope it. An unqualified `UPDATE` over a live table is the one statement worth reading three times.

**And the part that ⊥ the agent's call: raise an ALERT.** A data correction ⊧ a schema change — it needs a human deciding. STOP and say so in the chat BEFORE writing it, spelling out which rows change, how they are identified, and what happens if prod ⊥ match. Three paths, all needing that OK:
- a defensive data migration (rules above) — crosses to prod with the deploy;
- a SQL script left for a human to run in prod — **an un-run script = a dev/prod divergence nobody is tracking**. Un-flagged, it is forgotten by design;
- another route entirely (app-side backfill, ops procedure).

⊥ ever the fourth path: **editing prod data by hand** (the dashboard, a script run outside the repo). `execute_sql` on the prod MCP is read-only (Postgres refuses the write) and every query asks the owner for confirmation, and anything done by hand leaves no trace and surfaces months later as a bug nobody can explain.

## Folders
- **Draft (written, ⊥ promoted)**: `supabase/migrations-draft/`
- Promoted: `supabase/migrations/`
- Historical (read-only): `supabase/migrations-archive/`

> A draft left sitting there = **a change someone believed was shipped and isn't.** That's the point
> of the two folders: the failure is visible by construction, ⊥ something you have to remember to check.

## Flow
1. **Write** `supabase/migrations-draft/<desc>.sql`. ⊥ create it in `migrations/` by hand.
2. Edit SQL. (Optional: the `revisor-migraciones` agent + hook.)
3. **Probarlo** en una base descartable (abajo).
4. **Promote**: `node tools/deploy/promover-migracion.mjs <desc>` → `migrations/<version>_<desc>.sql`. Commit.
5. The CI applies it to prod when the PR reaches `main`.
6. No MCP configured for the repo yet → prod ⊥ touched; the migration stays as a file.

### Probar un borrador

Desde la raíz de antojo:

```bash
node tools/scripts/probar-borrador.mjs <desc>
node tools/scripts/probar-borrador.mjs <desc> --sql supabase/tests/permisos.sql
```

`<desc>` es el nombre del borrador sin `.sql`. El script arma una carpeta temporal fuera del repo, corre
`supa db start` (base nueva: todas las migraciones desde cero y el borrador al final), corre el `--sql` y
apaga. No toca la base compartida. Sale con código 1 si falla una migración o el SQL.

- La base arranca **sin datos ni usuarios**: el `--sql` crea los suyos. Las pruebas de `supabase/tests/` ya lo hacen.
- Una tabla nueva hace fallar `permisos.sql` hasta que la prueba la cubra. Es a propósito.
- Necesita `supa` y unos 1300 MB libres en el server. Si ya hay otra prueba corriendo, no la toca.

### If it fails
**The draft stays INTACT** — that's why the file is written before being promoted: so there's somewhere
to fix. Correct only what failed, same file, retry w/ the **same** `<desc>`.
⊥ a new file · ⊥ rewrite the whole migration · ⊥ change the name.

## Template
Copy as base for a new migration:

```sql
-- supabase/migrations-draft/add_earning_criteria.sql
-- ! ⊥ timestamp acá: lo asigna `promover-migracion.mjs` al pasar el archivo a `migrations/`.

DO $$
BEGIN
  -- idempotent create (table)
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name = 'earning_criteria'
  ) THEN
    CREATE TABLE public.earning_criteria (
      id_earning_criteria uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      nombre_criterio text NOT NULL,
      fecha_creacion timestamptz NOT NULL DEFAULT now()
    );
    ALTER TABLE public.earning_criteria ENABLE ROW LEVEL SECURITY;
  END IF;
END
$$;

-- idempotent RLS policy
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'earning_criteria'
      AND policyname = 'earning_criteria_select_auth'
  ) THEN
    CREATE POLICY earning_criteria_select_auth
      ON public.earning_criteria
      FOR SELECT
      USING (auth.uid() IS NOT NULL);
  END IF;
END
$$;

-- idempotent function
CREATE OR REPLACE FUNCTION public.set_earning_criteria_defaults()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
BEGIN
  IF NEW.fecha_creacion IS NULL THEN
    NEW.fecha_creacion := now();
  END IF;
  RETURN NEW;
END;
$function$;

-- idempotent trigger
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgname = 'trg_set_earning_criteria_defaults'
  ) THEN
    CREATE TRIGGER trg_set_earning_criteria_defaults
    BEFORE INSERT ON public.earning_criteria
    FOR EACH ROW
    EXECUTE FUNCTION public.set_earning_criteria_defaults();
  END IF;
END
$$;
```
