import assert from 'node:assert/strict';
import test, { after, mock } from 'node:test';

process.env.NODE_ENV = 'test';
process.env.BLEAN_TEST_DB = '1'; // A throwaway database in memory.
delete process.env.DATABASE_URL;
delete process.env.POSTGRES_URL;
process.env.GOOGLE_CLIENT_ID = 'test-id';
process.env.GOOGLE_CLIENT_SECRET = 'test-secret';
process.env.BETTER_AUTH_SECRET = 'only-for-tests-only-for-tests-only-for-tests';
process.env.BETTER_AUTH_URL = 'http://127.0.0.1:3100';

const { betterAuth } = await import('better-auth');
const { authOptions, isUcla } = await import('../lib/auth-options.mjs');
const { database, sql, setUp } = await import('../lib/db.mjs');
const { costOf, giveBack, personCode, reserve, settle, usesLeft } = await import('../lib/limits.mjs');
const { LIMITS } = await import('../lib/settings.mjs');
const auth = betterAuth({ ...authOptions(await database()), logger: { disabled: true } });
after(async () => (await database()).end());

test('only accounts run by UCLA count as UCLA', () => {
  const ok = (hd, email_verified = true) => isUcla({ hd, email_verified });
  assert.ok(ok('g.ucla.edu') && ok('ucla.edu') && ok('mednet.ucla.edu'));
  for (const hd of [undefined, '', 'gmail.com', 'usc.edu', 'fakeucla.edu', 'ucla.edu.evil.com', 'g.ucla.edu\nevil.com', ['ucla.edu']]) assert.ok(!ok(hd), String(hd));
  assert.ok(!ok('g.ucla.edu', false));
  assert.ok(!isUcla({ email: 'joe@g.ucla.edu', email_verified: true }), 'an address alone proves nothing');
  assert.ok(!isUcla(undefined));
});

/** Goes through the whole sign-in with a stand-in for Google. */
async function signIn(claims) {
  const base = 'http://127.0.0.1:3100/api/auth';
  const start = await auth.handler(new Request(`${base}/sign-in/social`, {
    method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://127.0.0.1:3100' }, body: JSON.stringify({ provider: 'google', callbackURL: '/', errorCallbackURL: '/' }),
  }));
  const state = new URL((await start.json()).url).searchParams.get('state');
  const cookie = start.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  const part = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const id_token = `${part({ alg: 'RS256' })}.${part({ iss: 'https://accounts.google.com', aud: 'test-id', iat: now, exp: now + 3600, name: 'Test', ...claims })}.x`;
  const fake = mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(String(url), 'https://oauth2.googleapis.com/token');
    return Response.json({ access_token: 'a', id_token, token_type: 'Bearer', expires_in: 3600 });
  });
  const back = await auth.handler(new Request(`${base}/callback/google?code=c&state=${state}`, { headers: { cookie } }));
  fake.mock.restore();
  const cookies = back.headers.getSetCookie().filter((c) => c.includes('session_token=') && !c.includes('Max-Age=0')).map((c) => c.split(';')[0]).join('; ');
  const session = cookies ? await auth.api.getSession({ headers: new Headers({ cookie: cookies }) }) : null;
  return { to: back.headers.get('location'), session };
}

test('a UCLA account can sign in; Gmail and other schools cannot', async () => {
  const bruin = await signIn({ sub: '1', email: 'joe@g.ucla.edu', email_verified: true, hd: 'g.ucla.edu' });
  assert.equal(bruin.session.user.email, 'joe@g.ucla.edu');
  for (const claims of [
    { sub: '2', email: 'joe@gmail.com', email_verified: true },
    { sub: '3', email: 'joe@usc.edu', email_verified: true, hd: 'usc.edu' },
    { sub: '4', email: 'fake@g.ucla.edu', email_verified: true },
    // Someone else's Google account that claims Joe's address must not get into Joe's account.
    { sub: '5', email: 'joe@g.ucla.edu', email_verified: true, hd: 'evil.com' },
  ]) {
    const { session, to } = await signIn(claims);
    assert.equal(session, null, claims.email);
    assert.match(to, /error=/);
  }
  assert.equal((await sql('select count(*)::int as n from "user"'))[0].n, 1);
  // Passwords and other ways in stay off.
  const other = await auth.handler(new Request('http://127.0.0.1:3100/api/auth/sign-up/email', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://127.0.0.1:3100' }, body: JSON.stringify({ email: 'a@g.ucla.edu', password: 'password1234', name: 'A' }) }));
  assert.ok(other.status >= 400);
});

test('ten uses a day each, even with many taps at once', async () => {
  const me = personCode('joe@g.ucla.edu');
  assert.equal(me, personCode(' JOE@g.ucla.edu '));
  assert.ok(!me.includes('joe'));
  const tries = await Promise.all(Array.from({ length: 25 }, () => reserve(me, 'message', 0.001, '2027-01-10')));
  assert.equal(tries.filter((t) => t.id).length, LIMITS.perPerson);
  assert.ok(tries.filter((t) => !t.id).every((t) => t.stop === 'person'));
  assert.equal(await usesLeft(me, '2027-01-10'), 0);
  assert.equal((await reserve(personCode('kim@g.ucla.edu'), 'photo', 0.001, '2027-01-10')).left, 9, 'other people are not affected');
  assert.equal(await usesLeft(me, '2027-01-11'), LIMITS.perPerson, 'it resets the next day');
  await giveBack(tries.find((t) => t.id).id);
  assert.equal(await usesLeft(me, '2027-01-10'), 1);
});

test('the whole site stops at its daily and monthly dollar limits', async () => {
  const at = (n) => personCode(`p${n}@g.ucla.edu`);
  const first = await reserve(at(1), 'message', LIMITS.perDay - 0.01, '2027-02-01');
  assert.equal((await reserve(at(2), 'message', 0.02, '2027-02-01')).stop, 'day');
  await settle(first.id, 0.5); // It really cost less, so there's room again.
  assert.ok((await reserve(at(2), 'message', 0.02, '2027-02-01')).id);
  for (let d = 2; d <= 28; d++) await reserve(at(3), 'message', 1, `2027-02-${String(d).padStart(2, '0')}`);
  assert.equal((await reserve(at(4), 'message', 0.5, '2027-02-28')).stop, 'month');
  assert.ok((await reserve(at(4), 'message', 0.5, '2027-03-01')).id, 'a new month starts fresh');
  const [{ total }] = await sql("select sum(dollars)::float as total from claude_uses where day between '2027-02-01' and '2027-02-28'");
  assert.ok(total <= LIMITS.perMonth, `spent ${total}`);
});

test('costs follow the token counts, including a backup model', () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
  near(costOf({ input_tokens: 1000, output_tokens: 500, cache_read_input_tokens: 10_000, cache_creation_input_tokens: 0 }, 'claude-sonnet-5-6'), 0.002 + 0.005 + 0.001);
  near(costOf({ input_tokens: 5, iterations: [{ model: 'claude-haiku-5-5', input_tokens: 1e6, output_tokens: 0 }, { model: 'claude-opus-5-5', input_tokens: 1e6, output_tokens: 0 }] }, 'claude-haiku-5-5'), 4.1);
  near(costOf(undefined, 'claude-haiku-5-5'), 0);
});

test('setting up the tables twice is harmless', async () => {
  await setUp(await database());
  assert.equal((await sql('select count(*)::int as n from "user"'))[0].n, 1);
});

test('a saved day is added up from the menu, belongs to one person, and can be replaced or removed', async () => {
  const { dayFrom, daysIn, forgetDay, keepDay } = await import('../lib/days.mjs');
  const { loadDay } = await import('../lib/foods.mjs');
  const { makePlans } = await import('../lib/planner.mjs');
  const { cleanRequest } = await import('../lib/request.mjs');
  const menu = await loadDay('2026-12-22');
  const request = cleanRequest({ calories: 2600, protein: 130, meals: { breakfast: 'hill', lunch: 'hill', dinner: 'hill' }, done: { breakfast: { calories: 500, protein: 20 } } });
  const { plans } = makePlans(menu, request);
  const sent = plans[0].meals.filter((m) => !m.gap).map((m) => ({ slot: m.slot, place: m.place, calories: 1, items: m.items.map((i) => ({ id: i.id, servings: i.servings, calories: 1 })) }));
  const kept = dayFrom(menu, request, sent);
  // Made-up numbers from the page are ignored, and what was already eaten still counts.
  assert.ok(Math.abs(kept.calories - (plans[0].total.calories + 500)) <= 3);
  assert.equal(kept.goal_calories, 2600);
  assert.deepEqual(kept.meals.map((m) => m.slot), ['breakfast', 'lunch', 'dinner']);
  for (const bad of [[], [...sent, sent[0]], [{ ...sent[0], items: [] }], [{ ...sent[0], place: 'Nowhere' }], [{ ...sent[0], items: [{ id: 'recipe-1', servings: 1 }] }]]) assert.throws(() => dayFrom(menu, request, bad));

  await keepDay('joe', '2026-12-22', kept);
  await keepDay('joe', '2026-12-22', { ...kept, calories: 2000 });
  await keepDay('kim', '2026-12-22', kept);
  const december = await daysIn('joe', '2026-12');
  assert.deepEqual(december.map((d) => [d.day, d.calories]), [['2026-12-22', 2000]]);
  assert.equal(december[0].meals[1].items.length, sent[0].items.length);
  assert.deepEqual(await daysIn('joe', '2026-11'), []);
  assert.deepEqual(await daysIn('joe', "2026-12'; drop table saved_days; --"), []);
  await forgetDay('joe', 'not a date');
  await forgetDay('joe', '2026-12-22');
  assert.equal((await daysIn('joe', '2026-12')).length, 0);
  assert.equal((await daysIn('kim', '2026-12')).length, 1, 'removing yours never touches anyone else');
});
