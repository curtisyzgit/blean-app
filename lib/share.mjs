// The link you send to a friend. The whole day is written in the link itself, so nothing is saved:
// only the date, places, foods and servings. Never a name, a goal, a diet or a dislike.
// It looks like /d/2027-01-08/b-study.768_l-panda.2xchow-mein, which is breakfast, then lunch.
import { PLACE_CHOICES, SLOTS, cleanRequest, isFoodId } from './request.mjs';

// Short names for places. Links people already sent use these, so never change one.
const PLACE_CODES = {
  'bruin-plate': 'bplate', 'de-neve-dining': 'deneve', 'epicuria-at-covel': 'covel', 'spice-kitchen': 'feast', 'bruin-bowl': 'bowl', 'bruin-cafe': 'cafe',
  'cafe-1919': '1919', 'epicuria-at-ackerman': 'epic', rendezvous: 'rende', 'the-drey': 'drey', 'the-study-at-hedrick': 'study', 'panda-express': 'panda', 'taco-bell': 'tbell',
};
const MOST_FOODS = 10; // in one meal

const shortId = (id) => id.replace(/^recipe-(?=\d+$)/, '');
const wholeId = (text) => (/^\d+$/.test(text) ? `recipe-${text}` : text);

/** The end of the link for one option, as shown on screen. Meals already eaten and empty ones are left out. */
export function sharePath(date, plan) {
  const meals = plan.meals.filter((m) => m.items.length).map((m) => {
    const place = Object.keys(PLACE_CHOICES).find((s) => PLACE_CHOICES[s].name === m.place);
    const foods = m.items.map((i) => `${i.servings > 1 ? `${i.servings}x` : ''}${shortId(i.id.replace(new RegExp(`^${place}-`), ''))}`);
    return `${m.slot[0]}-${[PLACE_CODES[place], ...foods].join('.')}`;
  });
  return `/d/${date}/${meals.join('_')}`;
}

/** Reads a link back into [{ slot, place, items: [{ id, servings }] }], or null if it isn't one of ours. */
export function readShare(code) {
  const meals = String(code).slice(0, 2000).split('_').map((part) => {
    const [, letter, rest] = /^([blds])-(.+)$/.exec(part) ?? [];
    if (!letter) return null;
    const [placeCode, ...foods] = rest.split('.');
    const place = Object.keys(PLACE_CODES).find((s) => PLACE_CODES[s] === placeCode);
    const chain = place === 'panda-express' || place === 'taco-bell' ? place : null;
    const items = foods.map((f) => {
      const [, servings, text] = /^(?:([2-6])x)?([a-z0-9-]+)$/.exec(f) ?? [];
      const id = text && (isFoodId(wholeId(text)) || !chain ? wholeId(text) : `${chain}-${text}`);
      return isFoodId(id) ? { id, servings: Number(servings ?? 1) } : null;
    });
    return place && items.length && items.length <= MOST_FOODS && items.every(Boolean) ? { slot: SLOTS.find((s) => s[0] === letter), place, items } : null;
  });
  return meals.every(Boolean) && new Set(meals.map((m) => m.slot)).size === meals.length ? meals : null;
}

/**
 * "Fit to my goal": the same places and main dishes, with portions and extras chosen for the
 * person who got the link. mine: their own settings. Their diet and dislikes still count.
 */
export function fitToMe(mine, meals) {
  const bySlot = (f) => Object.fromEntries(meals.map((m) => [m.slot, f(m)]));
  const extras = meals.flatMap((m) => m.items.slice(1).map((i) => i.id));
  return cleanRequest({
    ...mine, shared: true, done: {}, skip: [], sizes: {}, quick: [], picks: [extras, extras, extras],
    meals: { ...mine.meals, ...bySlot((m) => PLACE_CHOICES[m.place].area) }, places: bySlot((m) => m.place), likes: bySlot((m) => ({ tags: [], foods: [m.items[0].id] })),
  });
}
