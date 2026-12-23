// Keeps Claude's costs under control. Every use is reserved before Claude is asked,
// at the most it could cost, then corrected to the real cost afterwards.
import { createHmac } from 'node:crypto';
import { sql, together } from './db.mjs';
import { LIMITS, MODELS } from './settings.mjs';

export const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });

/**
 * A scrambled code for one person. It's the same every time they sign in, so deleting
 * an account and coming back doesn't give extra uses, but it can't be turned back into an email.
 */
export function personCode(email) {
  const secret = process.env.BETTER_AUTH_SECRET || (process.env.NODE_ENV === 'production' ? null : 'practice-only');
  if (!secret) throw new Error('BETTER_AUTH_SECRET is missing.');
  return createHmac('sha256', secret).update(`uses:${email.trim().toLowerCase()}`).digest('hex');
}

export async function usesLeft(person, day = today()) {
  const [{ used }] = await sql('select count(*)::int as used from claude_uses where person = $1 and day = $2', [person, day]);
  return Math.max(0, LIMITS.perPerson - used);
}

/** Sets one use aside. Returns { id, left } or { stop: 'person' | 'day' | 'month' }. */
export function reserve(person, kind, dollars, day = today()) {
  return together(async (query) => {
    // One at a time, so two quick taps can't both slip under a limit.
    await query('select pg_advisory_xact_lock(3100)');
    const [spent] = await query(`select
      count(*) filter (where person = $1 and day = $2)::int as mine,
      coalesce(sum(dollars) filter (where day = $2), 0)::float as day,
      coalesce(sum(dollars), 0)::float as month
      from claude_uses where day >= date_trunc('month', $2::date) and day < date_trunc('month', $2::date) + interval '1 month'`, [person, day]);
    if (spent.mine >= LIMITS.perPerson) return { stop: 'person' };
    if (spent.month + dollars > LIMITS.perMonth) return { stop: 'month' };
    if (spent.day + dollars > LIMITS.perDay) return { stop: 'day' };
    const [{ id }] = await query('insert into claude_uses (person, day, kind, dollars) values ($1, $2, $3, $4) returning id', [person, day, kind, dollars]);
    // The codes are only needed for this month and last month.
    await query("delete from claude_uses where day < $1::date - 62", [day]);
    return { id, left: LIMITS.perPerson - spent.mine - 1 };
  });
}

/** Records what it really cost. */
export const settle = (id, dollars) => sql('update claude_uses set dollars = $2, finished = true where id = $1', [id, dollars]);
/** Gives the person their use back when something went wrong, but still counts any money spent. */
export const giveBack = (id, dollars = 0) => sql("update claude_uses set person = 'given back', dollars = $2, finished = true where id = $1", [id, dollars]);

/** Dollars for one reply, from the token counts Claude reports. */
export function costOf(usage, model) {
  const attempts = usage?.iterations?.length ? usage.iterations : [usage ?? {}];
  return attempts.reduce((total, u) => {
    // A backup model we don't have a price for is counted at the highest price.
    const price = MODELS[u.model ?? model] ?? MODELS['claude-opus-5-6'];
    return total + ((u.input_tokens ?? 0) * price.in + (u.cache_creation_input_tokens ?? 0) * price.in * 1.25
      + (u.cache_read_input_tokens ?? 0) * price.cacheRead + (u.output_tokens ?? 0) * price.out) / 1e6;
  }, 0);
}
