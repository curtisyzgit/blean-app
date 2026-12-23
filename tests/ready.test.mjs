// What's switched on must follow the keys, because anything half set up has to stay hidden.
import assert from 'node:assert/strict';
import test from 'node:test';
import { accountsOn, typingOn } from '../lib/ready.mjs';

const GOOGLE = { GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'secret' };
const ACCOUNTS = { ...GOOGLE, DATABASE_URL: 'postgres://nowhere', BETTER_AUTH_SECRET: 'x'.repeat(32) };
const CLAUDE = { ANTHROPIC_API_KEY: 'key' };
const ALL = ['DATABASE_URL', 'POSTGRES_URL', ...Object.keys(ACCOUNTS), ...Object.keys(CLAUDE)];

function on(mode, keys) {
  for (const k of ALL) delete process.env[k];
  Object.assign(process.env, keys, { NODE_ENV: mode });
  return [accountsOn(), typingOn()];
}

test('on the live site, sign-in and typing wait for every key they need', () => {
  const none = [false, false];
  assert.deepEqual(on('production', {}), none);
  assert.deepEqual(on('production', CLAUDE), none);
  assert.deepEqual(on('production', { ...GOOGLE, ...CLAUDE }), none);
  for (const missing of Object.keys(ACCOUNTS)) {
    const { [missing]: _, ...rest } = ACCOUNTS;
    assert.deepEqual(on('production', { ...rest, ...CLAUDE }), none, `without ${missing}`);
  }
  assert.deepEqual(on('production', ACCOUNTS), [true, false]);
  assert.deepEqual(on('production', { ...ACCOUNTS, ...CLAUDE }), [true, true]);
});

test('on this computer, both work in practice mode', () => assert.deepEqual(on('development', {}), [true, true]));
