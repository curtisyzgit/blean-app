// The only place Bruin Lean talks to Claude. The key comes from ANTHROPIC_API_KEY, which
// lives in Vercel's settings (or .env.local on this computer), never in the code.
import Anthropic from '@anthropic-ai/sdk';
import { costOf, giveBack, reserve, settle } from './limits.mjs';
import { MODELS, MODEL_FOR } from './settings.mjs';

const hasKey = () => Boolean(process.env.ANTHROPIC_API_KEY);
/** 'on', 'practice' (this computer only, no key yet) or 'off'. */
export const claudeStatus = () => (hasKey() ? 'on' : process.env.NODE_ENV === 'production' ? 'off' : 'practice');

let client;

/**
 * Sends one request and returns { form, dollars }, { refused: true, dollars }
 * or { failed: true, dollars, why }. system: list of text blocks, the last one is reused
 * between requests (which costs much less). content: what's different this time.
 */
export async function askClaude({ system, content, form, model }) {
  client ??= new Anthropic({ timeout: 25_000, maxRetries: 1 });
  let reply;
  try {
    reply = await client.beta.messages.create({
      model, max_tokens: MODELS[model].most,
      system: system.map((text, i) => ({ type: 'text', text, ...(i === system.length - 1 ? { cache_control: { type: 'ephemeral' } } : {}) })),
      messages: [{ role: 'user', content }],
      output_config: { effort: MODELS[model].effort, format: { type: 'json_schema', schema: form } },
      // If Claude's safety filter wrongly stops a food question, a backup model answers it.
      // Haiku has no backup, so there it stays stopped.
      betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
    });
  } catch (err) {
    if (err instanceof Anthropic.APIConnectionTimeoutError) return { failed: true, why: 'timeout', dollars: null }; // It may still cost money.
    // No money left in the Claude account. Trying again won't help until the owner adds more.
    const broke = err?.status === 402 || (err instanceof Anthropic.APIError && /credit balance/i.test(err.message));
    const spent = err instanceof Anthropic.APIError && /reached your specified API usage limits|spend/i.test(err.message);
    // The message here is about how we asked, like a form that's too big. It never has the student's words.
    console.error('Claude request failed:', model, err?.status ?? err?.name, err?.error?.error?.type ?? '', err?.status === 400 ? String(err.error?.error?.message ?? '').slice(0, 200) : '');
    return { failed: true, why: broke ? 'credit' : spent ? 'month' : 'busy', dollars: 0 };
  }
  const dollars = costOf(reply.usage, model);
  if (reply.stop_reason === 'refusal') return { refused: true, dollars };
  try {
    if (reply.stop_reason !== 'end_turn') throw new Error(reply.stop_reason);
    return { form: JSON.parse(reply.content.filter((b) => b.type === 'text').map((b) => b.text).join('')), dollars };
  } catch (err) {
    console.error('Claude sent something unusable:', reply.stop_reason, err.name);
    return { failed: true, why: 'busy', dollars };
  }
}

/** The most one request could cost: every word we send, plus the longest reply. */
export function mostItCouldCost(characters, imageTokens, model) {
  const price = MODELS[model];
  return ((characters / 2.5 + imageTokens) * price.in * 1.25 + price.most * price.out) / 1e6;
}

/**
 * Uses one of a person's ten, asks Claude, and records the real cost.
 * Returns { stop } when a limit was hit, or { answer, left }.
 */
export async function askWithinLimits(person, kind, request, { imageTokens = 0, practice } = {}) {
  const characters = request.system.join('').length + JSON.stringify(request.form).length + request.length;
  const model = MODEL_FOR[kind];
  const practicing = claudeStatus() === 'practice';
  const held = await reserve(person, kind, practicing ? 0 : mostItCouldCost(characters, imageTokens, model));
  if (held.stop) return { stop: held.stop };
  let answer;
  try {
    answer = practicing ? { form: practice(), dollars: 0 } : await askClaude({ ...request, model });
  } catch (err) {
    await giveBack(held.id);
    throw err;
  }
  if (answer.failed) {
    // After a timeout we can't know the cost, so keep counting the most it could be.
    await giveBack(held.id, answer.dollars ?? mostItCouldCost(characters, imageTokens, model));
    return { stop: ['month', 'credit'].includes(answer.why) ? answer.why : 'busy', left: held.left + 1 };
  }
  await settle(held.id, answer.dollars);
  return { answer, left: held.left };
}
