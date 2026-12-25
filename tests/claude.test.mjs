// What people see when Claude can't answer. Uses a pretend Claude on this computer, so nothing is sent out.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test, { after } from 'node:test';

let reply;
const server = createServer((req, res) => { req.resume(); res.writeHead(reply.status, { 'content-type': 'application/json', 'x-should-retry': 'false' }).end(JSON.stringify({ type: 'error', error: { type: reply.type, message: reply.message } })); });
await new Promise((ready) => { server.listen(0, '127.0.0.1', ready); });
process.env.NODE_ENV = 'test';
process.env.BLEAN_TEST_DB = '1';
delete process.env.DATABASE_URL;
delete process.env.POSTGRES_URL;
process.env.ANTHROPIC_API_KEY = 'pretend';
process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${server.address().port}`;

const { askWithinLimits } = await import('../lib/claude.mjs');
const { database } = await import('../lib/db.mjs');
const { usesLeft } = await import('../lib/limits.mjs');
const { SAY } = await import('../lib/tags.mjs');
after(async () => { server.close(); (await database()).end(); });

test('running out of credit, a spending limit and a hiccup each get their own message, and none uses up a turn', async () => {
  const request = { system: ['rules'], content: '{}', form: { type: 'object', properties: {} }, length: 2 };
  for (const [status, type, message, stop] of [
    [400, 'invalid_request_error', 'Your credit balance is too low to access the Anthropic API.', 'credit'],
    [402, 'billing_error', 'There is an issue with your billing.', 'credit'],
    [400, 'invalid_request_error', 'You have reached your specified API usage limits.', 'month'],
    [529, 'overloaded_error', 'Overloaded', 'busy'],
  ]) {
    reply = { status, type, message };
    assert.equal((await askWithinLimits('someone', 'message', request)).stop, stop, message);
    assert.ok(SAY[stop]);
  }
  assert.equal(SAY.credit, 'piss off yo');
  assert.equal(await usesLeft('someone'), 10);
});
