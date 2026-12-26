/**
 * Integration-test glue (template) — copy to the project (e.g. src/test/integration-setup.ts)
 * & fill the [FILL PER PROJECT] bits. Implements the two mechanisms of testing-strategy.md §3.
 *
 *   asUser(role)          → supabase-js client authed AS a seeded role. App-path / Pattern B.
 *                           Goes through PostgREST (same as the app). Reset tables after (resetTables).
 *   withRollback(sub, fn) → SQL impersonation inside BEGIN…ROLLBACK. DB-level / Pattern A.
 *                           Self-cleaning; sees all DB-side effects (triggers/cascades) before rollback.
 *
 * ⚠️ Every test file importing this MUST declare `@vitest-environment node` at the top when the
 *    project's default Vitest environment is jsdom. Under jsdom, `TextEncoder` yields a
 *    `Uint8Array` from a different JS realm and `jose` rejects it with a nonsense-looking error:
 *    "must be one of type ... or Uint8Array. Received an instance of Uint8Array."
 *
 * ⚠️ The local anon key below is a PUBLIC constant of the local stack (same on every machine,
 *    only valid against 127.0.0.1) — but a secret scanner will still flag it as a JWT.
 *    Whitelist it in `.gitleaksignore` BY FINGERPRINT; never disable the rule.
 *
 * Deps (devDependencies): @supabase/supabase-js, postgres, jose
 * Env (from `supabase status -o env` on the ephemeral stack — testing-strategy.md §2):
 *   SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_DB_URL, SUPABASE_JWT_SECRET
 */
import { createClient } from '@supabase/supabase-js'
import postgres from 'postgres'
import { SignJWT } from 'jose'

// Local Supabase default JWT secret; override via env for a real stack.
const JWT_SECRET = new TextEncoder().encode(
  // ⊥ es un secreto: es la constante de la Supabase LOCAL, identica en toda maquina y
  // valida solo contra 127.0.0.1. Esta ademas whitelisteada por fingerprint en .gitleaksignore.
  // react-doctor-disable-next-line react-doctor/secret-in-fallback
  process.env.SUPABASE_JWT_SECRET ?? 'super-secret-jwt-token-with-at-least-32-characters-long'
)

// [FILL PER PROJECT] seeded test users → auth uid (must match tools/testing/test-seed.sql).
export const USERS = {
  admin: { sub: '00000000-0000-0000-0000-000000000001' },
  // operador:    { sub: "00000000-0000-0000-0000-000000000002" },
  // restringido: { sub: "00000000-0000-0000-0000-000000000003" },
} as const
export type Role = keyof typeof USERS

// [FILL PER PROJECT] fixed ids the seed inserts, so a test can name a row w/o querying for it.
// Ambient data is what makes an isolation test lie: "A ⊥ sees B's row" proves nothing if the id
// came from a select that RLS already filtered.
export const SEED = {
  filaDeA: '00000000-0000-0000-0000-0000000000a1',
  filaDeB: '00000000-0000-0000-0000-0000000000b1',
} as const

/** Mint a Supabase-compatible JWT for a seeded user. */
export async function mintJwt(sub: string): Promise<string> {
  return await new SignJWT({ sub, role: 'authenticated', aud: 'authenticated' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('1h')
    .sign(JWT_SECRET)
}

/** Pattern B — a supabase-js client that hits PostgREST AS the given seeded user. */
export async function asUser(role: Role) {
  const jwt = await mintJwt(USERS[role].sub)
  return createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, {
    global: { headers: { Authorization: `Bearer ${jwt}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

/**
 * Pattern B, logged OUT — the anon key alone, no Authorization header.
 *
 * Its own function and ⊥ `asUser` with an empty jwt: the anon path is a DIFFERENT policy branch
 * (`auth.uid()` is null), and it's the one nobody writes a test for.
 */
export function asAnon() {
  return createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

// One low-concurrency pg connection for Pattern A. The local CLI only hands out a raw ADMIN DB
// connection (SUPABASE_DB_URL) — a DBA socket, NOT an app identity. A raw admin connection does
// not run RLS, so testing through it would assert nothing (false pass). Hence `set local role
// authenticated` below is MANDATORY: it DROPS the harness's admin rights so the test runs under
// the SAME rules as a real user, hitting the SAME policies the app hits.
//
// ! This is a TEST-HARNESS mechanic only. The app has NO bypass for anyone: authorization is 100%
// PBAC via has_permission() in RLS. Superadmin is just a role carrying extra permissions — never
// special-cased, never a role check, never a BYPASSRLS app role. See guarnold-hub/base-proyectos/docs/guides/pbac.md.
const sql = postgres(process.env.SUPABASE_DB_URL!, { max: 1 })
class Rollback extends Error {}

/**
 * Pattern A — run `fn` impersonating a user, then ALWAYS roll back.
 * `fn` receives the tx; assert inside it (triggers/cascades/computed cols are visible pre-rollback).
 */
export async function withRollback(
  sub: string,
  fn: (tx: postgres.TransactionSql) => Promise<void>
) {
  try {
    await sql.begin(async (tx) => {
      // Order matters: claims first, then downgrade the role so RLS applies.
      await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub, role: 'authenticated' })}, true)`
      await tx.unsafe('set local role authenticated')
      await fn(tx)
      throw new Rollback() // force the transaction to roll back
    })
  } catch (e) {
    if (!(e instanceof Rollback)) throw e
  }
}

/** Pattern B cleanup — truncate tables a test wrote. Call in afterEach. [FILL] the table list per test. */
export async function resetTables(...tables: string[]) {
  if (tables.length) await sql`truncate ${sql(tables)} restart identity cascade`
}

/** Call once in a global teardown. */
export async function closeDb() {
  await sql.end()
}
