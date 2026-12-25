// Who is using the site right now.
import { betterAuth } from 'better-auth';
import { cookies, headers } from 'next/headers';
import { authOptions } from './auth-options.mjs';
import { database, together } from './db.mjs';
import { personCode } from './limits.mjs';
import { practiceAllowed, signInWith } from './ready.mjs';

export { signInWith };

const PRACTICE = 'blean-practice-sign-in';

export async function auth() {
  globalThis.bleanAuth ??= betterAuth(authOptions(await database()));
  return globalThis.bleanAuth;
}

/** The signed-in person, or null. */
export async function getPerson() {
  const way = signInWith();
  if (!way) return null;
  if (way === 'practice') {
    return (await cookies()).get(PRACTICE)?.value === 'yes'
      ? { id: 'practice', name: 'Practice Student', email: 'practice@g.ucla.edu', code: personCode('practice@g.ucla.edu') } : null;
  }
  const session = await (await auth()).api.getSession({ headers: await headers() });
  return session ? { id: session.user.id, name: session.user.name, email: session.user.email, code: personCode(session.user.email) } : null;
}

export async function practiceSignIn() {
  if (!practiceAllowed()) throw new Error('Practice sign-in only works on your own computer.');
  (await cookies()).set(PRACTICE, 'yes', { httpOnly: true, sameSite: 'lax', path: '/' });
}

export async function signOut() {
  if (signInWith() === 'practice') (await cookies()).delete(PRACTICE);
  else await (await auth()).api.signOut({ headers: await headers() });
}

/** Erases everything saved about someone. Only the scrambled limit codes stay, for up to 62 days. */
export async function deletePerson(id) {
  await together(async (query) => {
    for (const table of ['photo_numbers', 'saved_days', 'profiles']) await query(`delete from ${table} where user_id = $1`, [id]);
    for (const table of ['session', 'account']) await query(`delete from "${table}" where "userId" = $1`, [id]);
    await query('delete from "user" where id = $1', [id]);
  });
}
