// Checks that a request to Claude always goes out exactly once, whatever happens to the bot check.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startBotCheck, withProof } from '../app/proof.js';

const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
/** A pretend browser window. proof() stands in for loading Vercel's script. */
function browser(proof, reply = async () => 'answer') {
  const sent = [];
  const win = { fetch(url, init) { sent.push({ url, proof: init?.headers?.proof ?? null, body: init?.body }); return reply(); } };
  startBotCheck(win, () => {
    const before = win.fetch;
    win.fetch = async (url, init) => { const made = await proof(); return before(url, { ...init, headers: { ...init.headers, proof: made } }); };
  }, 40);
  return { win, sent };
}
const post = (win) => win.fetch('/', { method: 'POST', body: 'spicy lunch' });

test('a request to Claude carries the proof', async () => {
  const { win, sent } = browser(async () => 'yes');
  assert.equal(await withProof(() => post(win)), 'answer');
  assert.deepEqual(sent, [{ url: '/', proof: 'yes', body: 'spicy lunch' }]);
});

test('options, swaps and saving never touch the bot check', async () => {
  let asked = 0;
  const { win, sent } = browser(async () => { asked += 1; return 'yes'; });
  await post(win);
  await win.fetch('/menu');
  assert.equal(asked, 0);
  assert.deepEqual(sent.map((s) => s.proof), [null, null]);
});

test('a blocked script does not stop the request', async () => {
  const { win, sent } = browser(async () => { throw new Error('blocked'); });
  assert.equal(await withProof(() => post(win)), 'answer');
  await wait(70);
  assert.deepEqual(sent.map((s) => s.proof), [null]);
});

test('a script that never answers does not stop the request', async () => {
  const { win, sent } = browser(() => new Promise(() => {}));
  assert.equal(await withProof(() => post(win)), 'answer');
  assert.deepEqual(sent.map((s) => s.proof), [null]);
});

test('a proof that arrives late does not send the request again', async () => {
  const { win, sent } = browser(() => wait(80).then(() => 'late'));
  assert.equal(await withProof(() => post(win)), 'answer');
  await wait(90);
  assert.equal(sent.length, 1);
});

test('a dropped connection is reported, not sent again', async () => {
  const { win, sent } = browser(async () => 'yes', async () => { throw new Error('offline'); });
  await assert.rejects(withProof(() => post(win)), /offline/);
  await wait(60);
  assert.equal(sent.length, 1);
});
