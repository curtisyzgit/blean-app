// One day's request, in one shape. The form, the Claude box and the tap buttons all
// make this, and everything sent to the server is cleaned here before it's used.
import { GOALS } from './goals.mjs';
import { PLACES } from './places.mjs';
import { DIETS, TAG_NAMES } from './tastes.mjs';

export const SLOTS = ['breakfast', 'lunch', 'dinner', 'snack'];
export const AREAS = { hill: 'the Hill', ackerman: 'Ackerman' };
/** Every place someone can name. Panda Express and Taco Bell keep their data in data/restaurants. */
export const PLACE_CHOICES = {
  ...Object.fromEntries(Object.entries(PLACES).map(([slug, { name, area }]) => [slug, { name, area }])),
  'panda-express': { name: 'Panda Express', area: 'ackerman' },
  'taco-bell': { name: 'Taco Bell', area: 'ackerman' },
};
export const MIN_CALORIES = 1200;
export const MAX_CALORIES = 6000;
export const MIN_PROTEIN = 20;
export const MAX_PROTEIN = 400;

export const isFoodId = (id) => typeof id === 'string'
  && /^(recipe|ingredient)-\d{1,8}$|^custom-[0-9a-f-]{36}$|^(panda-express|taco-bell)-[a-z0-9-]{1,80}$/.test(id);

const listOf = (value, ok, most) => [...new Set((Array.isArray(value) ? value : []).filter(ok))].slice(0, most);
const whole = (value, least, most) => {
  const n = value === null || value === undefined || value === '' ? NaN : Math.round(Number(value));
  return n >= least && n <= most ? n : null;
};

/** One plain word or two, such as "mushrooms" or "peanut butter". Never a sentence. */
export const isFoodWord = (w) => typeof w === 'string' && w.length <= 24 && /^[a-z]{2,}( [a-z]{2,})?$/.test(w);

// When breakfast and lunch are over, on a 24-hour clock. Dinner never is, so there's always something to plan.
const OVER_AT = { breakfast: 11, lunch: 16 };
/** The hour at UCLA, 0 to 23. */
export const hourAtUCLA = (now = new Date()) => Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: 'America/Los_Angeles' }).format(now));
/** Meals that are over by now count as eaten, with the usual amount, until the student says otherwise. */
export function eatenByNow(meals, hour) {
  const over = Object.keys(OVER_AT).filter((s) => meals[s] && hour >= OVER_AT[s]);
  return SLOTS.some((s) => meals[s] && !over.includes(s)) ? Object.fromEntries(over.map((s) => [s, { calories: null, protein: null }])) : {};
}

/** Keeps only what we recognize. Anything else is dropped, never passed along. */
export function cleanRequest(raw) {
  const r = Object(raw);
  const perSlot = (value, clean) => Object.fromEntries(SLOTS.map((s) => [s, clean(Object(value)[s], s)]).filter(([, v]) => v !== null));
  return {
    calories: Number(r.calories), protein: Number(r.protein),
    // A blank goal means "don't watch this", which is different from 0.
    goals: Object.fromEntries(Object.keys(GOALS).filter((k) => String(Object(r.goals)[k] ?? '').trim() !== '').map((k) => [k, Number(r.goals[k])])),
    dislikes: String(r.dislikes ?? '').slice(0, 500),
    meals: Object.fromEntries(SLOTS.map((s) => [s, Object(r.meals)[s] ? String(r.meals[s]) : null])),
    avoid: listOf(r.avoid, isFoodWord, 12),
    diet: Object.hasOwn(DIETS, String(r.diet)) ? r.diet : null,
    places: perSlot(r.places, (v) => (typeof v === 'string' && Object.hasOwn(PLACE_CHOICES, v) ? v : null)),
    sizes: perSlot(r.sizes, (v) => (v === 'light' || v === 'big' ? v : null)),
    quick: listOf(r.quick, (s) => SLOTS.includes(s), 4),
    likes: Object.fromEntries(['day', ...SLOTS].map((scope) => {
      const wish = Object(Object(r.likes)[scope]);
      return [scope, { tags: listOf(wish.tags, (t) => TAG_NAMES.includes(t), 5), foods: listOf(wish.foods, isFoodId, 8) }];
    }).filter(([, w]) => w.tags.length || w.foods.length)),
    done: perSlot(r.done, (v) => (v && typeof v === 'object' ? { calories: whole(v.calories, 0, 4000), protein: whole(v.protein, 0, 300) } : null)),
    picks: (Array.isArray(r.picks) ? r.picks : []).slice(0, 3).map((ids) => listOf(ids, isFoodId, 12)),
    skip: listOf(r.skip, isFoodId, 60),
    shared: r.shared === true, // The places and dishes came from a friend's link.
  };
}
