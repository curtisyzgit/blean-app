// The numbers you might want to change. Prices are dollars per million tokens, from
// platform.claude.com/docs (checked December 25, 2026). effort is how hard it thinks, and
// most is the longest reply in tokens, thinking included. Haiku took 8 seconds
// with thinking on, even on low, so it's off. The other two can't turn it off.
export const MODELS = {
  'claude-haiku-5-5': { in: 0.1, out: 0.5, cacheRead: 0.01, effort: 'low', most: 4000, thinking: { type: 'disabled' } },
  'claude-sonnet-5-6': { in: 2, out: 10, cacheRead: 0.1, effort: 'low', most: 4000 },
  'claude-opus-5-6': { in: 4, out: 20, cacheRead: 0.2, effort: 'low', most: 4000 },
};
// Which Claude does what. Messages only need a form filled in, which Haiku is good at. Judging
// a plate from a photo is harder, and photos can change a dish's number for everyone.
const only = Object.hasOwn(MODELS, process.env.CLAUDE_MODEL ?? '') ? process.env.CLAUDE_MODEL : null; // Uses one model for both.
export const BACKUP = 'claude-sonnet-5-6'; // Answers when the first choice turns our request down.
export const MODEL_FOR = { message: only ?? 'claude-haiku-5-5', photo: only ?? 'claude-sonnet-5-6' };

export const LIMITS = {
  perPerson: 10, // Claude uses per person per day: messages and photos together
  perDay: 2, // dollars per day for the whole site
  perMonth: 25, // dollars per month for the whole site
};
