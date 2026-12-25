// The little removable tags, and the one question we may ask. All the words here
// were written by us. Claude can only choose which ones apply.
import { DIETS, TAGS } from './tastes.mjs';
import { AREAS, PLACE_CHOICES, SLOTS } from './request.mjs';

const comma = (n) => Math.round(n).toLocaleString('en-US');
const Big = (s) => s[0].toUpperCase() + s.slice(1);

/**
 * What the request asks for, compared with your usual settings (base).
 * names: { food id: name } for foods asked for by name. Returns [{ key, text }].
 */
export function tagsFor(r, base, names = {}) {
  const tags = [];
  const add = (key, text) => tags.push({ key, text });
  if (r.calories !== base.calories) add('calories', `${comma(r.calories)} cal`);
  if (r.protein !== base.protein) add('protein', `${comma(r.protein)}g protein`);
  if (r.diet && r.diet !== base.diet) add('diet', DIETS[r.diet].label);
  for (const w of r.avoid) if (!base.avoid?.includes(w)) add(`avoid:${w}`, `No ${w}`);
  if (r.shared) add('shared', 'Same places as your friend');
  // One tag for everything that came from a friend's link, instead of one for each place and dish.
  const fromFriend = (s) => r.shared && Boolean(r.places[s]);
  for (const [scope, { tags: liked, foods }] of Object.entries(r.likes)) {
    const where = scope === 'day' ? '' : ` at ${scope}`;
    for (const id of foods) if (names[id] && !fromFriend(scope)) add(`food:${scope}:${id}`, `${names[id]}${where}`);
    for (const t of liked) if (t !== 'specific') add(`like:${scope}:${t}`, `${TAGS[t].label}${where}`);
  }
  for (const s of SLOTS) {
    if (r.meals[s] === null) { if (base.meals[s] !== null) add(`skip:${s}`, `No ${s}`); continue; }
    if (r.done[s]) { add(`done:${s}`, `${Big(s)} eaten${r.done[s].calories === null ? '' : ` (${comma(r.done[s].calories)} cal)`}`); continue; }
    if (fromFriend(s)) { /* Covered by the one tag. */ } else if (r.places[s]) add(`place:${s}`, `${Big(s)} at ${PLACE_CHOICES[r.places[s]].name}`);
    else if (r.meals[s] !== (base.meals[s] ?? 'hill')) add(`area:${s}`, `${Big(s)} ${r.meals[s] === 'hill' ? 'on' : 'at'} ${AREAS[r.meals[s]]}`);
    if (r.sizes[s]) add(`size:${s}`, `${Big(r.sizes[s])} ${s}`);
    if (r.quick.includes(s)) add(`quick:${s}`, `Quick ${s}`);
  }
  return tags;
}

/** The same request with one tag taken off. */
export function withoutTag(r, key, base) {
  const [kind, a, b] = key.split(':');
  const next = structuredClone(r);
  next.picks = []; // Claude chose these for the old request.
  next.skip = [];
  if (kind === 'shared') {
    Object.assign(next, { shared: false, places: {}, meals: { ...base.meals } });
    for (const s of SLOTS) if (next.likes[s]) next.likes[s].foods = [];
  }
  if (kind === 'calories' || kind === 'protein') next[kind] = base[kind];
  if (kind === 'diet') next.diet = base.diet ?? null;
  if (kind === 'avoid') next.avoid = next.avoid.filter((w) => w !== a);
  if (kind === 'like') next.likes[a].tags = next.likes[a].tags.filter((t) => t !== b);
  if (kind === 'food') next.likes[a].foods = next.likes[a].foods.filter((f) => f !== b);
  if (kind === 'skip') next.meals[a] = base.meals[a];
  if (kind === 'area' || kind === 'place') { next.meals[a] = base.meals[a] ?? 'hill'; delete next.places[a]; }
  if (kind === 'done') delete next.done[a];
  if (kind === 'size') delete next.sizes[a];
  if (kind === 'quick') next.quick = next.quick.filter((s) => s !== a);
  return next;
}

const like = (tag) => (r) => { r.likes.day = { tags: [...new Set([...(r.likes.day?.tags ?? []), tag])], foods: r.likes.day?.foods ?? [] }; };
const size = (slot, how) => (r) => { r.meals[slot] ??= 'hill'; r.sizes[slot] = how; };
const spot = (slots, area) => (r) => { for (const s of slots) if (r.meals[s]) { r.meals[s] = area; delete r.places[s]; } };

/** We may ask one of these, once, with buttons to tap. Tapping never uses up a Claude use. */
export const QUESTIONS = {
  mood: { ask: 'What sounds good?', answers: [['Something spicy', like('spicy')], ['Comfort food', like('comfort')], ['Something light', like('light')], ['Fresh', like('fresh')], ['Surprise me', () => {}]] },
  lighter: { ask: 'Which meal should be lighter?', answers: [['Breakfast', size('breakfast', 'light')], ['Lunch', size('lunch', 'light')], ['Dinner', size('dinner', 'light')]] },
  bigger: { ask: 'Which meal should be bigger?', answers: [['Breakfast', size('breakfast', 'big')], ['Lunch', size('lunch', 'big')], ['Dinner', size('dinner', 'big')]] },
  where: { ask: 'Where are you eating?', answers: [['All on the Hill', spot(SLOTS, 'hill')], ['Lunch at Ackerman', spot(['lunch'], 'ackerman')], ['Dinner at Ackerman', spot(['dinner'], 'ackerman')], ['Lunch and dinner at Ackerman', spot(['lunch', 'dinner'], 'ackerman')]] },
};

export function answerQuestion(r, question, n) {
  const next = structuredClone(r);
  next.picks = [];
  next.skip = [];
  QUESTIONS[question].answers[n][1](next);
  return next;
}

/** Fixed replies. Nothing Claude writes is ever shown. */
export const SAY = {
  offTopic: 'I can only help with food at UCLA. Try something like “spicy lunch, light dinner” or “no breakfast, craving noodles.”',
  allergy: 'You mentioned an allergy. We’ll try to leave that food out, but UCLA’s allergen lists can be wrong, so nothing here is guaranteed safe. Always check with dining staff.',
  floor: 'We don’t plan days under 1,200 calories, so we used 1,200. If you’re thinking about eating very little, UCLA’s dietitian or CAPS can help.',
  ceiling: 'We used 6,000 calories, the most we plan for.',
  person: 'That’s all 10 for today. You get 10 more at midnight. Goals, meals and swaps still work.',
  day: 'Messages have hit today’s limit for everyone. They’ll be back tomorrow. Goals, meals and swaps still work.',
  month: 'Messages have hit this month’s limit for everyone. They’ll be back next month. Goals, meals and swaps still work.',
  credit: 'piss off yo', // The Claude account is out of money. The owner's words.
  busy: 'Claude didn’t answer just now. That one didn’t count, so please try again in a minute.',
  signIn: 'Sign in with your UCLA Google account first.',
  notReady: 'Messages aren’t set up on this site yet. Clear the box and tap Get options: goals, meals and swaps all work.',
  empty: 'Type what you feel like eating first.',
  bot: 'We couldn’t tell that you’re a person, so we stopped there. Turn off any ad blocker for this site, refresh the page and try again. Goals, meals and swaps still work.',
};
