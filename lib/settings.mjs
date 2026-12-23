// The numbers you might want to change. Prices are dollars per million tokens, from
// platform.claude.com/docs (checked December 22, 2026).
export const MODELS = {
  'claude-haiku-5-5': { in: 0.1, out: 0.5, cacheRead: 0.01 },
  'claude-sonnet-5-6': { in: 2, out: 10, cacheRead: 0.1 },
  'claude-opus-5-6': { in: 4, out: 20, cacheRead: 0.2 },
};
// Which Claude to use. We'll compare all three and then you pick.
export const MODEL = Object.hasOwn(MODELS, process.env.CLAUDE_MODEL ?? '') ? process.env.CLAUDE_MODEL : 'claude-opus-5-6';

export const LIMITS = {
  perPerson: 10, // Claude uses per person per day: messages and photos together
  perDay: 2, // dollars per day for the whole site
  perMonth: 25, // dollars per month for the whole site
};
