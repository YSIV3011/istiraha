// @vitest-environment node
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

/** Stand-ins for what Supabase provides: auth schema + uid(), API roles, realtime publication, storage tables, default grants. */
const STUB = `
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create publication supabase_realtime;
create schema storage;
create table storage.buckets (id text primary key, name text not null, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text, owner uuid, created_at timestamptz default now());
alter table storage.objects enable row level security;
`
// Like a new Supabase project: NO default table or function grants to the API roles, and functions are not
// executable by PUBLIC either. Every grant the app needs must come from the migrations themselves.
const DEFAULTS = `
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public revoke execute on functions from public;
`
const GRANTS = `
grant usage on schema auth to anon, authenticated;
grant usage on schema storage to anon, authenticated;
grant all on all tables in schema storage to anon, authenticated;
`

export type TestDb = Awaited<ReturnType<typeof makeDb>>

export async function makeDb() {
  const db = new PGlite({ extensions: { pgcrypto } })
  await db.exec(STUB)
  await db.exec(DEFAULTS)
  const dir = join(process.cwd(), 'supabase', 'migrations')
  for (const f of readdirSync(dir).filter(f => f.endsWith('.sql')).sort()) await db.exec(readFileSync(join(dir, f), 'utf8'))
  await db.exec(GRANTS)

  /** Run the next statements as a signed-in API user (uid), or as superuser when uid is null. */
  const as = async (uid: string | null) => {
    await db.exec('reset role')
    if (uid === null) return
    await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uid])
    await db.exec('set role authenticated')
  }
  const rpc = async <T = unknown>(fn: string, args: unknown[] = []) => {
    const params = args.map((_, i) => `$${i + 1}`).join(', ')
    const res = await db.query<{ r: T }>(`select public.${fn}(${params}) as r`, args)
    return res.rows[0]?.r as T
  }
  const newUid = () => crypto.randomUUID()
  return { db, as, rpc, newUid }
}
