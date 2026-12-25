// Builds day plans with ordinary arithmetic and search. No AI.
import { makeDislikeCheck, parseDislikes } from './dislikes.mjs';
import { GOALS, goalMet, goalMiss } from './goals.mjs';
import { ounces } from './issues.mjs';
import { nameOptions } from './names.mjs';
import { AREAS, MAX_CALORIES, MAX_PROTEIN, MIN_CALORIES, MIN_PROTEIN, PLACE_CHOICES, SLOTS } from './request.mjs';
import { DIETS, TAGS, TAG_NAMES, fitsDiet, matchesTag } from './tastes.mjs';

const SHARES = { breakfast: 0.25, lunch: 0.34, dinner: 0.33, snack: 0.08 };
const SIZES = { light: 0.55, big: 1.4 }; // compared with that meal's usual share
const LEAST_LEFT = { breakfast: 300, lunch: 300, dinner: 300, snack: 100 }; // never plan less than this for a meal
const MAX_OUNCES_ON_PLATE = 26; // food in one meal, not counting drinks
const HUGE_MEAL = 1400; // calories; past this a single meal gets hard to finish
const BIG_MEAL = 650; // calories; from here a second, different main dish is realistic
const CLOSE_ENOUGH = 0.05; // calories within 5% of the target

/** Same inputs always give the same plans, which makes them testable. */
function randomFrom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Why a food can't be planned, or null if it can. */
export function whyNotUsable(food) {
  if (food.kind === 'build-your-own') return 'build-your-own';
  if (food.hidden) return 'turned off by you';
  if (food.calories === null || food.protein_g === null) return 'numbers missing';
  if (!food.calories) return '0 calories published';
  if (food.issues.some((i) => i.startsWith('says '))) return "numbers don't add up";
  const oz = ounces(food.serving_size);
  const limit = { dessert: 8, snack: 10, drink: 24 }[food.category] ?? 20;
  if (oz > limit) return 'serving looks like more than one portion';
  return null;
}

/** Realistic numbers of servings for one person. */
export function portionChoices(food, allYouCanEat) {
  const oz = ounces(food.serving_size);
  if (['drink', 'dessert', 'snack', 'dressing', 'salad'].includes(food.category) || oz === null) return [1];
  // [smallest sensible amount, largest amount in ounces, most servings]
  const [least, most, count] = {
    main: [3, 12, allYouCanEat ? 2 : 1], breakfast: [3, 10, allYouCanEat ? 2 : 1],
    side: [2.5, 8, 6], fruit: [3, 8, 6], soup: [4, 12, 2],
  }[food.category];
  const low = Math.max(1, Math.ceil(least / oz - 0.1));
  const high = Math.max(low, Math.min(count, Math.floor(most / oz)));
  // A tiny item that would need many servings to be a meal isn't a real main dish.
  if (low > count) return [];
  return Array.from({ length: high - low + 1 }, (_, i) => low + i);
}

const MEAL_NAMES = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner' };

function openStatus(place, slot) {
  if (!place.hours) return 'unknown';
  if (slot === 'snack') return Object.values(place.hours).some((h) => h !== 'Closed') ? 'open' : 'closed';
  const h = place.hours[MEAL_NAMES[slot]];
  return h === undefined ? 'unknown' : h === 'Closed' ? 'closed' : 'open';
}

/** Whether an item is served at this meal, and whether it was meant for it. */
function servedAt(entry, slot) {
  if (entry.meals) return slot === 'snack' ? null : entry.meals.includes(slot) ? 'meal' : null;
  const period = (entry.period ?? '').toLowerCase();
  if (/all day/.test(period) || !period) return 'all-day';
  if (slot === 'snack') return null; // Dining halls aren't for popping in for a snack.
  if (/brunch/.test(period)) return slot === 'dinner' ? null : 'meal';
  return period.split(' ').includes(slot) ? 'meal' : null;
}

function foodsFor(place, slot, usable) {
  const groups = {};
  const seen = new Set();
  for (const entry of place.entries) {
    const { food } = entry;
    const served = servedAt(entry, slot);
    if (!served || seen.has(food.id) || !usable(food)) continue;
    const servings = portionChoices(food, place.allYouCanEat);
    if (!servings.length) continue;
    seen.add(food.id);
    let role = { salad: 'main' }[food.category] ?? food.category;
    if (slot === 'snack') {
      if (['main', 'soup', 'dressing', 'side'].includes(role)) continue;
      if (role !== 'drink' && role !== 'fruit') { if (food.calories > 450) continue; role = 'main'; }
    } else if (slot === 'breakfast') {
      // All-day menus mix everything, so only take breakfast foods in the morning.
      if (role === 'breakfast') role = 'main';
      else if (['dessert', 'dressing', 'snack', 'soup'].includes(role)) continue;
      else if (served === 'all-day' && ['main', 'side'].includes(role)) continue;
    } else if (role === 'breakfast') continue;
    // A bowl or plate comes with one base, such as rice, that isn't a side to pile on.
    (groups[entry.base ? 'base' : role] ??= []).push({ food, servings });
  }
  return groups;
}

const pick = (list, random) => list[Math.floor(random() * list.length)];

const styleOf = (name) => name.match(/caesar|asian|bbq|ranch|balsamic/i)?.[0].toLowerCase();
/** Caesar dressing on a Caesar salad, and not on the others. Vegan salads only get vegan dressing. */
function dressingsFor(salad, dressings) {
  const style = styleOf(salad.name);
  const vegan = /vegan/i.test(salad.name);
  const fine = dressings.filter(({ food }) => /dressing|vinaigrette/i.test(food.name) && (!vegan || /vegan/i.test(food.name)));
  const same = fine.filter(({ food }) => style && styleOf(food.name) === style);
  const others = fine.filter(({ food }) => styleOf(food.name) !== 'caesar');
  return [same, others, dressings].find((list) => list.length);
}

/** Makes many sensible meals at one place: one main, plus a few extras. */
function mealsAt(place, slot, usable, target, random) {
  const groups = foodsFor(place, slot, usable);
  if (!groups.main) return [];
  const extras = { snack: ['fruit', 'drink'], breakfast: ['fruit', 'drink', 'side'] }[slot]
    ?? (groups.base ? ['side'] : ['side', 'side', 'soup', 'fruit', 'drink', 'dessert', 'snack']);
  const available = extras.filter((e) => groups[e]);
  const meals = new Map();
  for (const main of groups.main) {
    for (const servings of main.servings) {
      for (let n = 0; n < 60; n++) {
        const items = [{ food: main.food, servings }];
        if (groups.base) items.push({ food: pick(groups.base, random).food, servings: 1 });
        const most = slot === 'snack' ? 1 : place.allYouCanEat ? 4 : 3;
        const count = n === 0 ? 0 : Math.floor(random() * (most + 1));
        const roles = [...available].sort(() => random() - 0.5).slice(0, count);
        // For example a salad with a sandwich, or chicken with a slice of pizza.
        if (target >= BIG_MEAL && slot !== 'snack' && servings === 1 && n % (groups.base ? 2 : 4) === 1) {
          const second = pick(groups.main, random);
          if (second.food.id !== main.food.id) items.push({ food: second.food, servings: 1, second: true });
        }
        for (const role of roles) {
          const extra = pick(groups[role], random);
          if (items.some((i) => i.food.id === extra.food.id)) continue;
          items.push({ food: extra.food, servings: pick(extra.servings, random) });
        }
        if (main.food.category === 'salad' && groups.dressing) {
          items.push({ food: pick(dressingsFor(main.food, groups.dressing), random).food, servings: 1 });
        }
        if (ouncesIn(items) > MAX_OUNCES_ON_PLATE) continue;
        const calories = caloriesIn(items);
        if (calories < target * 0.35 || calories > target * 1.9) continue;
        const key = items.map((i) => `${i.food.id}x${i.servings}`).sort().join();
        if (meals.has(key)) continue;
        meals.set(key, {
          slot, place, calories,
          protein: proteinIn(items), items, more: nutrientsIn(items),
          fuss: Math.max(0, items.length - 3) * 1.5 + (servings > 1 ? 1 : 0)
            + (items.some((i) => i.second) && !groups.base ? 5 : 0)
            + items.filter((i) => i.food.category === 'dessert').length * 2,
        });
      }
    }
  }
  return [...meals.values()];
}

const sum = (list, f) => list.reduce((s, x) => s + f(x), 0);

/** Lower is better. Calories and protein matter most, then variety and balance. */
function cost(day, targets, usedBefore, n) {
  const meals = day.filter(Boolean);
  const calories = sum(meals, (m) => m.calories) + (targets.reserved?.calories ?? 0);
  const protein = sum(meals, (m) => m.protein) + (targets.reserved?.protein ?? 0);
  const off = Math.abs(calories - targets.calories) / targets.calories;
  let total = off * 150 + Math.max(0, off - CLOSE_ENOUGH) * 600;
  if (protein < targets.protein) total += 25 + (targets.protein - protein) / targets.protein * 1500;
  total += Math.max(0, protein / targets.protein - 1.3) * 25;
  for (const [key, target] of Object.entries(targets.goals)) {
    const amount = sum(meals, (m) => m.more[key].total) + (targets.reserved?.goals[key] ?? 0);
    const miss = goalMiss(GOALS[key].kind, amount, target);
    if (miss) total += 12 + miss * 220;
    // Aim inside the target, not just barely at its edge.
    if (GOALS[key].kind === 'about') total += Math.abs(amount - target) / Math.max(target, 5) * 30;
  }
  const treats = { snack: 0, dessert: 0 }; // chips and sweets: at most about one of each a day
  const seen = new Set();
  for (const m of meals) {
    const offShare = (m.calories - targets.calories * targets.shares[m.slot]) / targets.calories;
    // When you ask for a light or big meal, its size matters a lot more.
    const missesSize = (targets.sizes[m.slot] === 'light' && offShare > 0) || (targets.sizes[m.slot] === 'big' && offShare < 0);
    total += offShare ** 2 * 350 + (missesSize ? Math.abs(offShare) * 400 : 0)
      + Math.max(0, m.calories - HUGE_MEAL) * 0.08 + m.fuss;
    m.items.forEach(({ food }, i) => {
      if (seen.has(food.id)) total += 12;
      seen.add(food.id);
      if (food.category in treats && ++treats[food.category] > 1) total += 30;
      // Repeating a food is fine when it's the very thing you asked for.
      if (usedBefore.has(food.id) && !m.asked.has(food.id)) total += i === 0 ? 60 : 4;
    });
    total += m.wish + (m.picked[n] ?? 0) + (n === 2 ? m.fresh ?? 0 : 0);
  }
  for (const wish of targets.dayWishes) {
    const times = meals.filter((m) => m.meets.has(wish)).length;
    total += times ? -4 * Math.min(times - 1, 2) : 120;
  }
  return total;
}

const EVERYDAY = ['pizza', 'burger', 'sandwich', 'salad', 'chicken', 'breakfast'];
const isEveryday = (food) => /\bbox\b/i.test(food.name) || EVERYDAY.some((t) => matchesTag(food, t));
/**
 * For the third option, "Try something new". A nudge, like Claude's picks, towards smaller
 * places, somewhere the first two options don't go, and mains that aren't the usual ones.
 */
function findFresh(options, plans) {
  const seen = new Set(plans.flatMap((p) => p.meals.map((m) => m.place)));
  for (const m of options.flat()) {
    if (m.slot === 'snack') continue;
    m.fresh = (m.place.allYouCanEat ? 0 : -8) + (seen.has(m.place.name) ? 0 : -8)
      + (m.slot === 'breakfast' || isEveryday(m.items[0].food) ? 0 : -8);
  }
}

function bestDay(options, targets, usedBefore, random, n) {
  let best = null;
  for (let start = 0; start < 25; start++) {
    const day = options.map((o) => pick(o, random));
    let score = cost(day, targets, usedBefore, n);
    for (let improved = true; improved;) {
      improved = false;
      day.forEach((_, slot) => {
        for (const meal of options[slot]) {
          const old = day[slot];
          day[slot] = meal;
          const next = cost(day, targets, usedBefore, n);
          if (next < score - 1e-9) { score = next; improved = true; } else day[slot] = old;
        }
      });
    }
    if (!best || score < best.score) best = { score, day };
  }
  return best.day;
}

const round = (n) => Math.round(n * 10) / 10;

export class PlanError extends Error {}

/**
 * input: a cleaned request (lib/request.mjs). input.meals has breakfast, lunch, dinner
 * and snack, each "hill", "ackerman" or null for skipping it.
 */
function checkInput({ calories, protein, meals, goals = {}, done = {} }) {
  if (!(calories >= MIN_CALORIES && calories <= MAX_CALORIES)) throw new PlanError('Please enter calories between 1,200 and 6,000.');
  if (!(protein >= MIN_PROTEIN && protein <= MAX_PROTEIN)) throw new PlanError('Please enter protein between 20 and 400 grams.');
  if (protein * 4 > calories * 0.6) throw new PlanError('That much protein would take up over 60% of your calories. Try less protein or more calories.');
  for (const slot of SLOTS) {
    const area = meals?.[slot] ?? null;
    if (area !== null && !Object.hasOwn(AREAS, area)) throw new PlanError(`Please choose where you are having ${slot}.`);
  }
  if (['breakfast', 'lunch', 'dinner'].filter((s) => meals[s]).length < 2) throw new PlanError('Bruin Lean plans at least two meals a day. Please add one back.');
  if (SLOTS.every((s) => !meals[s] || done[s])) throw new PlanError('Every meal is marked as already eaten, so there is nothing left to plan.');
  for (const [key, target] of Object.entries(goals)) {
    const goal = Object.hasOwn(GOALS, key) && GOALS[key];
    if (!goal) throw new PlanError("That isn't something Bruin Lean can watch.");
    if (!(target >= 0 && target <= goal.max)) throw new PlanError(`Please enter ${goal.label.toLowerCase()} between 0 and ${goal.max} grams.`);
  }
  // Protein and carbs have about 4 calories per gram, fat about 9.
  const { carbs_g: carbs, fat_g: fat } = goals;
  const adds = Math.round(protein * 4 + (carbs ?? 0) * 4 + (fat ?? 0) * 9);
  const all = carbs !== undefined && fat !== undefined;
  if (adds > calories * 1.1 || (all && adds < calories * 0.9)) {
    const names = ['protein', carbs !== undefined && 'carbs', fat !== undefined && 'fat'].filter(Boolean).join(' and ').replace(' and ', all ? ', ' : ' and ');
    throw new PlanError(`Your ${names} add up to about ${adds.toLocaleString('en-US')} calories, but your goal is ${calories.toLocaleString('en-US')}. Change one so they match.`);
  }
}

/**
 * Everything the search aims for. Skipped meals hand their share to the others, and
 * meals you already ate are taken off first.
 */
function targetsFor(input, gaps = []) {
  const { protein, meals, goals = {}, sizes = {}, done = {}, likes = {} } = input;
  const having = SLOTS.filter((s) => meals[s]);
  const told = having.filter((s) => typeof done[s]?.calories === 'number');
  const rest = having.filter((s) => !told.includes(s));
  const eaten = sum(told, (s) => done[s].calories);
  // If you've had most of your calories already, the meals left are small but still meals.
  const calories = Math.max(input.calories, eaten + sum(rest.filter((s) => !done[s]), (s) => LEAST_LEFT[s]));
  const weight = (s) => SHARES[s] * (SIZES[sizes[s]] ?? 1);
  const allWeights = sum(rest, weight);
  const shares = Object.fromEntries(having.map((s) => [s, told.includes(s)
    ? done[s].calories / calories : (weight(s) / allWeights) * ((calories - eaten) / calories)]));
  const away = [...gaps, ...having.filter((s) => done[s])]; // counted, but not planned
  const proteinOf = (s) => done[s]?.protein ?? protein * shares[s];
  const part = sum(away, (s) => shares[s]);
  return {
    calories, protein, goals, shares, gaps, proteinOf, sizes,
    done: having.filter((s) => done[s]), assumed: (s) => typeof done[s]?.calories !== 'number', raised: calories > input.calories,
    dayWishes: [...(likes.day?.tags ?? []), ...(likes.day?.foods.length ? ['asked'] : [])],
    reserved: away.length ? {
      calories: calories * part, protein: sum(away, proteinOf),
      goals: Object.fromEntries(Object.entries(goals).map(([k, v]) => [k, v * part])),
    } : null,
  };
}

const NONE = { tags: [], foods: [] };
// Cravings that a side, drink or dessert can satisfy. The rest should be about the main dish.
const FINE_AS_SIDE = new Set(['sweet', 'coffee', 'veggies', 'fruit', 'soup', 'salad', 'rice', 'crispy', 'fresh', 'warm', 'light']);
/** Works out once, for each possible meal, how well it fits what was asked for. */
function weighWishes(meal, { likes = {}, quick = [], picks = [], shared = false }) {
  const has = (tag) => meal.items.some((i) => matchesTag(i.food, tag));
  const { tags: dayTags, foods: dayFoods } = likes.day ?? NONE;
  const { tags, foods } = likes[meal.slot] ?? NONE;
  meal.asked = new Set([...dayFoods, ...foods]);
  meal.meets = new Set(dayTags.filter(has));
  if (meal.items.some((i) => dayFoods.includes(i.food.id))) meal.meets.add('asked');
  const mains = meal.items.filter((i) => i === meal.items[0] || i.second);
  const onlyOnSide = (tag) => has(tag) && !FINE_AS_SIDE.has(tag) && !mains.some((i) => matchesTag(i.food, tag));
  meal.wish = tags.filter((t) => !has(t)).length * 120 + tags.filter(onlyOnSide).length * 55
    + dayTags.filter(onlyOnSide).length * 6
    // A friend's dish matters a bit less than one they asked for, so their own goal still comes first.
    + (foods.length && !meal.items.some((i) => foods.includes(i.food.id)) ? (shared ? 50 : 80) : 0)
    + (quick.includes(meal.slot) && meal.place.allYouCanEat ? 40 : 0);
  // Claude's picks for each option. They only nudge: calories and protein still decide.
  meal.picked = picks.map((ids) => Math.max(-40, sum(meal.items, (i) => (ids.includes(i.food.id) ? (i === meal.items[0] ? -30 : -8) : 0))));
  meal.fits = meal.meets.size + tags.filter(has).length * 2 - tags.filter(onlyOnSide).length + (foods.length && meal.wish < 80 ? 1 : 0) + (meal.picked.some((p) => p < 0) ? 1 : 0);
  return meal;
}

/** Decides which foods on this day can be used, and keeps count of why others can't. */
function sortFoods(day, { dislikes = '', avoid = [], diet = null }) {
  const terms = parseDislikes([dislikes, ...avoid].join(','));
  const disliked = makeDislikeCheck(terms);
  const matched = new Set();
  const excluded = {};
  const decided = new Map();
  const usable = (food) => {
    if (!decided.has(food.id)) {
      const term = disliked(food);
      if (term) matched.add(term);
      const why = whyNotUsable(food) ?? (term ? 'your dislikes' : diet && !fitsDiet(food, diet) ? `not labeled ${DIETS[diet].label.toLowerCase()}` : null);
      if (why) excluded[why] = (excluded[why] ?? 0) + 1;
      decided.set(food.id, !why);
    }
    return decided.get(food.id);
  };
  day.places.forEach((p) => p.entries.forEach((e) => usable(e.food)));
  return { usable, excluded, unmatched: terms.filter((t) => !matched.has(t)) };
}

function describeItem({ food, servings }) {
  const oz = ounces(food.serving_size);
  return {
    id: food.id, name: food.name, category: food.category, servings, serving_size: food.serving_size,
    total_oz: oz === null ? null : round(oz * servings),
    calories: round(food.calories * servings), protein: round(food.protein_g * servings),
    more: Object.fromEntries(Object.keys(GOALS).map((k) => [k, typeof food[k] === 'number' ? round(food[k] * servings) : null])),
    tags: TAG_NAMES.filter((t) => matchesTag(food, t)),
    source_url: food.source_url, corrected: Object.keys(food.corrected).some((f) => !['hidden', 'category'].includes(f)), custom: food.custom,
    missingAllergens: food.missingAllergens.map((m) => m.allergen),
    estimate: food.estimate ? { ...food.estimate, listed: { calories: round(food.estimate.listed.calories * servings), protein: round(food.estimate.listed.protein_g * servings) } } : null,
  };
}

const caloriesIn = (items) => sum(items, (i) => i.food.calories * i.servings);
const proteinIn = (items) => sum(items, (i) => i.food.protein_g * i.servings);
/** Adds up the optional nutrients, counting foods that don't publish one. */
const nutrientsIn = (items) => Object.fromEntries(Object.keys(GOALS).map((k) => [k, {
  total: sum(items, (i) => (i.food[k] ?? 0) * i.servings), unknown: items.filter((i) => typeof i.food[k] !== 'number').length,
}]));
const ouncesIn = (items) => sum(items, (i) => (i.food.category === 'drink' ? 0 : (ounces(i.food.serving_size) ?? 4) * i.servings));

const inSentence = (label) => (/^(Asian|Mexican|Italian)$/.test(label) ? label : label.toLowerCase());

/**
 * Why a food (or, without an id, a whole meal) is there: [{ slot, id, label }]. Checked
 * against the foods really in the option. Written by code.
 */
function reasonsFor(chosen, { likes = {}, sizes = {}, places = {}, quick = [], shared = false }) {
  const why = [];
  const everywhere = chosen.flatMap((m) => m.items.map((i) => ({ slot: m.slot, food: i.food })));
  for (const [scope, { tags, foods }] of Object.entries(likes)) {
    const here = scope === 'day' ? everywhere : everywhere.filter((i) => i.slot === scope);
    const asked = here.find((i) => foods.includes(i.food.id));
    if (asked) why.push({ slot: asked.slot, id: asked.food.id, label: shared && scope !== 'day' ? 'Same as your friend' : 'You asked for it' });
    for (const tag of tags) {
      const match = here.find((i) => matchesTag(i.food, tag));
      if (match && match !== asked) why.push({ slot: match.slot, id: match.food.id, label: TAGS[tag].label });
    }
  }
  for (const m of chosen) {
    if (sizes[m.slot]) why.push({ slot: m.slot, label: sizes[m.slot] === 'light' ? 'Lighter' : 'Bigger' });
    if (places[m.slot] === m.place.slug) { if (!shared) why.push({ slot: m.slot, label: 'Your pick' }); }
    else if (quick.includes(m.slot) && !m.place.allYouCanEat) why.push({ slot: m.slot, label: 'Quick' });
  }
  return why;
}

/** Cravings this one option doesn't meet, so it never quietly pretends to. */
function missedBy(chosen, { likes = {} }) {
  const planned = chosen.map((m) => m.slot);
  return Object.entries(likes).filter(([scope]) => scope === 'day' || planned.includes(scope)).flatMap(([scope, { tags }]) => {
    const here = chosen.filter((m) => scope === 'day' || m.slot === scope).flatMap((m) => m.items);
    return tags.filter((t) => !here.some((i) => matchesTag(i.food, t))).map((t) => `Not in this one: ${inSentence(TAGS[t].label)}${scope === 'day' ? '' : ` at ${scope}`}`);
  });
}

/** One meal as the screen shows it. */
const describeMeal = (m) => ({
  slot: m.slot, place: m.place.name, status: openStatus(m.place, m.slot),
  noMealSwipes: m.place.acceptsMealSwipes === false, placeNote: m.place.note ?? null,
  calories: round(caloriesIn(m.items)), protein: round(proteinIn(m.items)), items: m.items.map(describeItem),
});

/** Turns chosen meals into what the screen shows, adding up totals from the foods. */
function describePlan(chosen, targets, input) {
  const { calories, protein, goals, shares, gaps, reserved, done, assumed, proteinOf } = targets;
  const meals = chosen.map(describeMeal);
  for (const slot of [...gaps, ...done]) {
    const eaten = done.includes(slot);
    meals.push({
      slot, place: eaten ? null : 'Ackerman', gap: true, done: eaten, assumed: eaten && assumed(slot),
      calories: Math.round(calories * shares[slot]), protein: Math.round(proteinOf(slot)), items: [],
    });
  }
  meals.sort((a, b) => SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot));
  const more = nutrientsIn(chosen.flatMap((m) => m.items));
  const total = { calories: round(sum(chosen, (m) => caloriesIn(m.items))), protein: round(sum(chosen, (m) => proteinIn(m.items))) };
  return {
    meals, total, why: reasonsFor(chosen, input), missed: missedBy(chosen, input),
    goals: Object.entries(goals).map(([key, target]) => {
      const amount = round(more[key].total);
      return { key, target, total: amount, unknown: more[key].unknown, ok: goalMet(GOALS[key].kind, round(amount + (reserved?.goals[key] ?? 0)), target) };
    }),
    caloriesOk: Math.abs(total.calories + (reserved?.calories ?? 0) - calories) <= calories * CLOSE_ENOUGH,
    proteinOk: total.protein + (reserved?.protein ?? 0) >= protein,
  };
}

/**
 * day: from loadDay(). Returns { plans, notes, excluded, gaps }.
 */
export function makePlans(day, input) {
  checkInput(input);
  const { protein, meals: spots, places: wanted = {}, done = {}, likes = {}, skip = [] } = input;
  const { shares, calories, raised } = targetsFor(input);
  const { usable, excluded, unmatched } = sortFoods(day, input);

  const random = randomFrom(calories * 31 + protein * 7 + day.date.split('-').join('') % 9973 + skip.length * 101);
  const notes = [];
  const options = [];
  const gaps = [];
  if (raised) notes.push("You've had most of today's calories already, so what's left is smaller than usual, but still enough for real meals.");
  for (const slot of Object.keys(shares)) {
    if (done[slot]) continue;
    const area = spots[slot];
    const target = calories * shares[slot];
    const places = day.places.filter((p) => p.area === area);
    const mealsFrom = (list) => list.flatMap((p) => mealsAt(p, slot, usable, target, random));
    let meals = [];
    if (wanted[slot]) {
      const place = places.find((p) => p.slug === wanted[slot]);
      meals = place ? mealsFrom([place]) : [];
      if (meals.length && openStatus(place, slot) === 'closed') notes.push(`${place.name} is listed as closed for ${slot} on this date, so check before you go.`);
      if (!meals.length) notes.push(`${PLACE_CHOICES[wanted[slot]].name} has nothing that fits for ${slot} on this date, so ${slot} is somewhere else ${area === 'hill' ? 'on the Hill' : 'at Ackerman'}.`);
    }
    if (!meals.length) meals = mealsFrom(places.filter((p) => openStatus(p, slot) !== 'closed'));
    if (!meals.length) {
      meals = mealsFrom(places.filter((p) => openStatus(p, slot) === 'closed'));
      if (meals.length) {
        notes.push(`Everywhere ${area === 'hill' ? 'on the Hill' : 'at Ackerman'} with a menu is listed as closed for ${slot}, so these ${slot} ideas may not be available.`);
      }
    }
    if (meals.length) {
      for (const m of meals) weighWishes(m, input);
      // Trying every combination is slow, so keep a varied sample: the best fits first, then a mix.
      const mixed = meals.length > 700 ? meals.map((m) => [random(), m]).sort((a, b) => a[0] - b[0]).map((x) => x[1]) : meals;
      const fits = mixed.filter((m) => m.fits > 0).sort((a, b) => b.fits - a.fits).slice(0, 400);
      options.push(meals.length > 700 ? [...fits, ...mixed.filter((m) => !fits.includes(m)).slice(0, 700 - fits.length)] : meals);
    } else if (area === 'ackerman') {
      gaps.push(slot);
      notes.push(places.some((p) => p.entries.length)
        ? `Nothing at Ackerman fits what you asked for at ${slot}, so it's left for you to fill.`
        : `There is no Ackerman menu for ${slot} on this date, so it's left for you to fill.`);
    } else if (slot === 'snack') {
      notes.push("There's no snack on this menu, so your other meals are a bit bigger.");
    } else {
      throw new PlanError(`There isn't enough food on this menu to plan ${slot}. Try another date or fewer dislikes.`);
    }
  }
  for (const t of unmatched) notes.push(`Nothing on this menu matched "${t}". Check the spelling if that's a surprise.`);

  if (!options.length) throw new PlanError('None of those places have a menu for this date. Try the Hill for at least one meal.');
  const targets = targetsFor(input, gaps);
  const used = new Set(skip);
  const plans = [];
  for (let n = 0; n < 3; n++) {
    if (n === 2) findFresh(options, plans);
    const chosen = bestDay(options, targets, used, random, n);
    chosen.forEach((m) => m.items.forEach((i) => used.add(i.food.id)));
    plans.push(describePlan(chosen, targets, input));
  }
  // Say so when a wish couldn't be met, instead of quietly ignoring it.
  for (const [scope, { tags, foods }] of Object.entries(likes)) {
    if (scope !== 'day' && !options.some((o) => o[0].slot === scope)) continue;
    const at = scope === 'day' ? 'today' : `for ${scope}`;
    const inPlans = plans.flatMap((p) => p.meals.filter((m) => scope === 'day' || m.slot === scope).flatMap((m) => m.items.map((i) => i.id)));
    const foodsById = new Map(day.places.flatMap((p) => p.entries.map((e) => [e.food.id, e.food])));
    for (const tag of tags) {
      if (!inPlans.some((id) => matchesTag(foodsById.get(id), tag))) notes.push(`We couldn't fit anything ${inSentence(TAGS[tag].label)} in ${at}, so these are the closest options.`);
    }
    const named = foodsById.get(foods[0]);
    if (named && !usable(named)) notes.push(`${named.name} doesn't fit your diet or what you leave out, so we picked something else ${at}.`);
    else if (named && input.shared && scope !== 'day' && !inPlans.some((id) => foods.includes(id))) notes.push(`${named.name} doesn't fit your goal, so we picked something else ${at}.`);
    else if (named && !inPlans.some((id) => foods.includes(id))) {
      const spotsWithIt = day.places.filter((p) => p.entries.some((e) => e.food.id === named.id)).map((p) => p.name).join(' and ');
      notes.push(`We couldn't fit ${named.name} in ${at}. It's on the menu at ${spotsWithIt}, which may be closed or not where you're eating.`);
    }
  }
  const names = nameOptions(plans, input);
  return { plans: plans.map((p, n) => ({ ...p, name: names[n] })), notes, excluded, gaps };
}

const outdated = () => new PlanError('This menu has changed. Please get new options.');

/**
 * Looks up everything on screen again, instead of trusting numbers sent by the page.
 * plan: [{ slot, place, items: [{ id, servings }] }].
 */
function lookUp(day, input, plan) {
  const chosen = plan.map((m) => {
    const place = day.places.find((p) => p.name === m.place);
    if (!place || !(m.slot in SHARES)) throw outdated();
    return {
      slot: m.slot, place,
      items: m.items.map(({ id, servings }) => {
        const food = place.entries.find((e) => e.food.id === id)?.food;
        if (!food || !Number.isInteger(servings) || servings < 1 || servings > 6 || food.calories === null || food.protein_g === null) throw outdated();
        return { food, servings };
      }),
    };
  });
  const gaps = SLOTS.filter((s) => input.meals[s] === 'ackerman' && !input.done?.[s] && !chosen.some((m) => m.slot === s));
  return { chosen, targets: targetsFor(input, gaps) };
}

/** Adds up one option again from the menu. Used when a day is saved. */
export function sumPlan(day, input, plan) {
  checkInput(input);
  const { chosen, targets } = lookUp(day, input, plan);
  if (!chosen.length || new Set(chosen.map((m) => m.slot)).size !== chosen.length || chosen.some((m) => !m.items.length)) throw outdated();
  return describePlan(chosen, targets, input);
}

/**
 * A day from a friend's link, added up from the menu. shared: from readShare().
 * gone: how many of its foods aren't on the menu any more. Null when nothing is left.
 */
export function sharedDay(day, shared) {
  let gone = 0;
  const chosen = shared.map(({ slot, place: slug, items }) => {
    const place = day.places.find((p) => p.slug === slug);
    const found = items.map(({ id, servings }) => ({ food: place?.entries.find((e) => e.food.id === id)?.food, servings }))
      .filter(({ food }) => food && !food.hidden && food.calories !== null && food.protein_g !== null);
    gone += items.length - found.length;
    return { slot, place, items: found };
  }).filter((m) => m.items.length).sort((a, b) => SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot));
  if (!chosen.length) return null;
  const items = chosen.flatMap((m) => m.items);
  const { carbs_g: carbs, fat_g: fat } = nutrientsIn(items);
  return {
    meals: chosen.map(describeMeal), gone,
    total: { calories: round(caloriesIn(items)), protein: round(proteinIn(items)), carbs: round(carbs.total), fat: round(fat.total) },
    notListed: { carbs: carbs.unknown, fat: fat.unknown },
  };
}

const EXTRAS = ['side', 'soup', 'fruit', 'snack', 'dessert'];

/**
 * Other foods that could replace one item in a plan, as shown on screen.
 * Each option comes with the whole new plan, so totals are never guessed.
 */
export function findSwaps(day, input, plan, slot, itemId, most = 8) {
  checkInput(input);
  const { usable } = sortFoods(day, input);
  const { chosen, targets } = lookUp(day, input, plan);
  const meal = chosen.find((m) => m.slot === slot);
  const old = meal?.items.find((i) => i.food.id === itemId);
  if (!old) throw outdated();

  const groups = foodsFor(meal.place, slot, usable);
  const roleOf = (food) => Object.keys(groups).find((g) => groups[g].some((x) => x.food.id === food.id)) ?? food.category;
  const oldRole = roleOf(old.food);
  const roles = EXTRAS.includes(oldRole) ? EXTRAS : [oldRole];
  const inPlan = new Set(chosen.flatMap((m) => m.items.map((i) => i.food.id)));
  const before = { calories: old.food.calories * old.servings, protein: old.food.protein_g * old.servings };
  const others = meal.items.filter((i) => i !== old);

  const options = [];
  for (const role of roles) {
    for (const { food, servings } of groups[role] ?? []) {
      if (inPlan.has(food.id)) continue;
      let best = null;
      for (const n of servings) {
        const item = { food, servings: n };
        // Without a salad left, its dressing goes too.
        const saladLeft = [item, ...others].some((i) => i.food.category === 'salad');
        const items = meal.items.map((i) => (i === old ? item : i)).filter((i) => saladLeft || i.food.category !== 'dressing');
        if (ouncesIn(items) > MAX_OUNCES_ON_PLATE) continue;
        const next = describePlan(chosen.map((m) => (m === meal ? { ...m, items } : m)), targets, input);
        const missed = Math.abs(next.total.calories + (targets.reserved?.calories ?? 0) - targets.calories);
        const short = Math.max(0, targets.protein - next.total.protein - (targets.reserved?.protein ?? 0));
        const watched = sum(next.goals, (g) => goalMiss(GOALS[g.key].kind, g.total + (targets.reserved?.goals[g.key] ?? 0), g.target));
        const rank = missed + short * 12 + watched * 400 + (role === oldRole ? 0 : 80);
        if (!best || rank < best.rank) {
          best = {
            rank, item: describeItem(item), plan: next,
            change: { calories: round(food.calories * n - before.calories), protein: round(food.protein_g * n - before.protein) },
            removed: meal.items.filter((i) => i !== old && !items.includes(i)).map((i) => i.food.name),
          };
        }
      }
      if (best) options.push(best);
    }
  }
  return options.sort((a, b) => a.rank - b.rank).slice(0, most).map(({ rank, ...option }) => option);
}
