// The database: accounts, saved goals, saved days, daily limits and photo numbers.
// On your computer it's a small practice database in .data/. On the live site it's
// the Postgres database whose address Vercel puts in DATABASE_URL.
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const address = () => process.env.DATABASE_URL || process.env.POSTGRES_URL || null;
const isDevelopment = () => process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test';

const TABLES = `
create table if not exists claude_uses (
  id bigint generated always as identity primary key,
  person text not null, -- a scrambled code, so limits still count after an account is deleted
  day date not null,
  kind text not null check (kind in ('message', 'photo')),
  dollars numeric(12, 6) not null, -- the most it could cost at first, then the real cost
  finished boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists claude_uses_day on claude_uses (day, person);
create table if not exists profiles (
  user_id text primary key,
  settings jsonb not null,
  updated_at timestamptz not null default now()
);
create table if not exists saved_days (
  user_id text not null,
  day date not null,
  calories integer not null,
  protein integer not null,
  goal_calories integer not null,
  goal_protein integer not null,
  meals jsonb not null, -- names and numbers as they were that day
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);
create table if not exists photo_numbers (
  id bigint generated always as identity primary key,
  user_id text not null,
  food_id text not null,
  food_name text not null,
  day date not null,
  servings integer not null,
  published_calories numeric(8, 1) not null, -- never changed by a photo
  blean_calories numeric(8, 1) not null,
  photo_calories numeric(8, 1) not null,
  final_calories numeric(8, 1) not null,
  confidence text not null check (confidence in ('low', 'medium', 'high')),
  ratio numeric(6, 3), -- photo compared with published; empty when it shouldn't count
  created_at timestamptz not null default now()
);
create index if not exists photo_numbers_food on photo_numbers (food_id) where ratio is not null;
create index if not exists photo_numbers_user on photo_numbers (user_id);
`;

/** Makes the practice database look like the real one. It can only do one thing at a time. */
async function practicePool(folder) {
  const { PGlite } = await import('@electric-sql/pglite');
  const db = await PGlite.create(folder);
  let last = Promise.resolve();
  return {
    async connect() {
      const before = last;
      let release;
      last = new Promise((done) => { release = done; });
      await before;
      return {
        async query(text, values) {
          const r = await db.query(text, values);
          return { rows: r.rows, rowCount: r.affectedRows || r.rows.length, command: text.trim().split(/\s/)[0].toUpperCase() };
        },
        release,
      };
    },
    end: () => db.close(),
  };
}

async function open() {
  const url = address();
  if (url) {
    const { default: pg } = await import('pg');
    return new pg.Pool({ connectionString: url, max: 3, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 8_000 });
  }
  let folder = 'memory://';
  if (!process.env.BLEAN_TEST_DB) {
    folder = join(/* turbopackIgnore: true */ process.cwd(), '.data', 'practice-db');
    await mkdir(folder, { recursive: true });
  }
  const pool = await practicePool(folder);
  await setUp(pool);
  return pool;
}

/** Whether there's a database to use. The live site has none until you add one. */
export const hasDatabase = () => Boolean(address()) || isDevelopment();

/** One shared connection. Kept on globalThis so saving a file in development doesn't open another. */
export function database() {
  if (!hasDatabase()) throw new Error('No database is set up.');
  if (!globalThis.bleanDatabase) {
    globalThis.bleanDatabase = open();
    globalThis.bleanDatabase.catch(() => { globalThis.bleanDatabase = null; });
  }
  return globalThis.bleanDatabase;
}

/** Runs steps together: either all of them happen or none do. */
export async function together(work) {
  const client = await (await database()).connect();
  try {
    await client.query('begin');
    const result = await work((text, values) => client.query(text, values).then((r) => r.rows));
    await client.query('commit');
    return result;
  } catch (err) {
    await client.query('rollback').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/** Runs one database command. Values always go in separately, never pasted into the text. */
export async function sql(text, values = []) {
  const client = await (await database()).connect();
  try {
    return (await client.query(text, values)).rows;
  } finally {
    client.release();
  }
}

/** Creates any tables that don't exist yet. Safe to run again and again. */
export async function setUp(pool) {
  const client = await pool.connect();
  try {
    for (const statement of TABLES.split(/;\s*\n/).map((s) => s.trim()).filter(Boolean)) await client.query(statement);
  } finally {
    client.release();
  }
  const { getMigrations } = await import('better-auth/db/migration');
  const { authOptions } = await import('./auth-options.mjs');
  await (await getMigrations(authOptions(pool))).runMigrations();
}
