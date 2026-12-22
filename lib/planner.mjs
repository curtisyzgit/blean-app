// Builds day plans with ordinary arithmetic and search. No AI.
import { makeDislikeCheck, parseDislikes } from './dislikes.mjs';
import { GOALS, goalMet, goalMiss } from './goals.mjs';
import { ounces } from './issues.mjs';

const SHARES = { breakfast: 0.25, lunch: 0.34, dinner: 0.33, snack: 0.08 };
const SLOTS = Object.keys(SHARES);
const MAX_OUNCES_ON_PLATE = 26; // food in one meal, not counting drinks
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
          items.push({ food: pick(groups.dressing, random).food, servings: 1 });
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
function cost(day, targets, usedBefore) {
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
    total += ((m.calories - targets.calories * targets.shares[m.slot]) / targets.calories) ** 2 * 350 + m.fuss;
    m.items.forEach(({ food }, i) => {
      if (seen.has(food.id)) total += 12;
      seen.add(food.id);
      if (food.category in treats && ++treats[food.category] > 1) total += 30;
      if (usedBefore.has(food.id)) total += i === 0 ? 60 : 4;
    });
  }
  return total;
}

function bestDay(options, targets, usedBefore, random) {
  let best = null;
  for (let start = 0; start < 25; start++) {
    const day = options.map((o) => pick(o, random));
    let score = cost(day, targets, usedBefore);
    for (let improved = true; improved;) {
      improved = false;
      day.forEach((_, slot) => {
        for (const meal of options[slot]) {
          const old = day[slot];
          day[slot] = meal;
          const next = cost(day, targets, usedBefore);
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

const AREAS = { hill: 'the Hill', ackerman: 'Ackerman' };

/** input.meals: { breakfast, lunch, dinner, snack }, each "hill", "ackerman" or null for skipping it. */
function checkInput({ calories, protein, meals, goals = {} }) {
  if (!(calories >= 1200 && calories <= 6000)) throw new PlanError('Please enter calories between 1,200 and 6,000.');
  if (!(protein >= 20 && protein <= 400)) throw new PlanError('Please enter protein between 20 and 400 grams.');
  if (protein * 4 > calories * 0.6) throw new PlanError('That much protein would take up over 60% of your calories. Try less protein or more calories.');
  for (const slot of SLOTS) {
    const area = meals?.[slot] ?? null;
    if (area === null && ['lunch', 'dinner'].includes(slot)) throw new PlanError(`Please choose where you are having ${slot}.`);
    if (area !== null && !Object.hasOwn(AREAS, area)) throw new PlanError(`Please choose where you are having ${slot}.`);
  }
  for (const [key, target] of Object.entries(goals)) {
    const goal = Object.hasOwn(GOALS, key) && GOALS[key];
    if (!goal) throw new PlanError("That isn't something Blean can watch.");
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

/** Everything the search aims for. Skipped meals hand their share to the others. */
function targetsFor({ calories, protein, meals, goals = {} }, gaps = []) {
  const having = SLOTS.filter((s) => meals[s]);
  const whole = sum(having, (s) => SHARES[s]);
  const shares = Object.fromEntries(having.map((s) => [s, SHARES[s] / whole]));
  const part = sum(gaps, (s) => shares[s]);
  return {
    calories, protein, goals, shares, gaps,
    reserved: gaps.length ? {
      calories: calories * part, protein: protein * part,
      goals: Object.fromEntries(Object.entries(goals).map(([k, v]) => [k, v * part])),
    } : null,
  };
}

/** Decides which foods on this day can be used, and keeps count of why others can't. */
function sortFoods(day, dislikes) {
  const terms = parseDislikes(dislikes);
  const disliked = makeDislikeCheck(terms);
  const matched = new Set();
  const excluded = {};
  const decided = new Map();
  const usable = (food) => {
    if (!decided.has(food.id)) {
      const term = disliked(food);
      if (term) matched.add(term);
      const why = whyNotUsable(food) ?? (term ? 'your dislikes' : null);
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
    source_url: food.source_url, corrected: Object.keys(food.corrected).some((f) => !['hidden', 'category'].includes(f)), custom: food.custom,
    missingAllergens: food.missingAllergens.map((m) => m.allergen),
  };
}

const caloriesIn = (items) => sum(items, (i) => i.food.calories * i.servings);
const proteinIn = (items) => sum(items, (i) => i.food.protein_g * i.servings);
/** Adds up the optional nutrients, counting foods that don't publish one. */
const nutrientsIn = (items) => Object.fromEntries(Object.keys(GOALS).map((k) => [k, {
  total: sum(items, (i) => (i.food[k] ?? 0) * i.servings), unknown: items.filter((i) => typeof i.food[k] !== 'number').length,
}]));
const ouncesIn = (items) => sum(items, (i) => (i.food.category === 'drink' ? 0 : (ounces(i.food.serving_size) ?? 4) * i.servings));

/** Turns chosen meals into what the screen shows, adding up totals from the foods. */
function describePlan(chosen, { calories, protein, goals, shares, gaps, reserved }) {
  const meals = chosen.map((m) => ({
    slot: m.slot, place: m.place.name, status: openStatus(m.place, m.slot),
    noMealSwipes: m.place.acceptsMealSwipes === false, placeNote: m.place.note ?? null,
    calories: round(caloriesIn(m.items)), protein: round(proteinIn(m.items)), items: m.items.map(describeItem),
  }));
  for (const slot of gaps) {
    meals.push({ slot, place: 'Ackerman', gap: true, calories: Math.round(calories * shares[slot]), protein: Math.round(protein * shares[slot]), items: [] });
  }
  meals.sort((a, b) => SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot));
  const more = nutrientsIn(chosen.flatMap((m) => m.items));
  const total = { calories: round(sum(chosen, (m) => caloriesIn(m.items))), protein: round(sum(chosen, (m) => proteinIn(m.items))) };
  return {
    meals, total,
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
  const { calories, protein, dislikes = '', meals: spots } = input;
  const { shares } = targetsFor(input);
  const { usable, excluded, unmatched } = sortFoods(day, dislikes);

  const random = randomFrom(calories * 31 + protein * 7 + day.date.split('-').join('') % 9973);
  const notes = [];
  const options = [];
  const gaps = [];
  for (const slot of Object.keys(shares)) {
    const area = spots[slot];
    const target = calories * shares[slot];
    const places = day.places.filter((p) => p.area === area);
    const mealsFrom = (list) => list.flatMap((p) => mealsAt(p, slot, usable, target, random));
    let meals = mealsFrom(places.filter((p) => openStatus(p, slot) !== 'closed'));
    if (!meals.length) {
      meals = mealsFrom(places.filter((p) => openStatus(p, slot) === 'closed'));
      if (meals.length) {
        notes.push(`Everywhere ${area === 'hill' ? 'on the Hill' : 'at Ackerman'} with a menu is listed as closed for ${slot}, so these ${slot} ideas may not be available.`);
      }
    }
    if (meals.length) {
      // Trying every combination is slow, so keep a varied sample.
      options.push(meals.length > 700 ? meals.map((m) => [random(), m]).sort((a, b) => a[0] - b[0]).slice(0, 700).map((x) => x[1]) : meals);
    } else if (area === 'ackerman') {
      gaps.push(slot);
      notes.push(`There is no Ackerman menu for ${slot} on this date, so it's left for you to fill. You can add Ackerman foods on the Foods page.`);
    } else if (slot === 'snack') {
      notes.push("There's no snack on this menu, so your other meals are a bit bigger.");
    } else {
      throw new PlanError(`There isn't enough food on this menu to plan ${slot}. Try another date or fewer dislikes.`);
    }
  }
  for (const t of unmatched) notes.push(`Nothing on this menu matched "${t}". Check the spelling if that's a surprise.`);

  if (!options.length) throw new PlanError('None of those places have a menu for this date. Try the Hill for at least one meal.');
  const targets = targetsFor(input, gaps);
  const used = new Set();
  const plans = [];
  for (let n = 0; n < 3; n++) {
    const chosen = bestDay(options, targets, used, random);
    chosen.forEach((m) => m.items.forEach((i) => used.add(i.food.id)));
    plans.push(describePlan(chosen, targets));
  }
  return { plans, notes, excluded, gaps };
}

const EXTRAS = ['side', 'soup', 'fruit', 'snack', 'dessert'];

/**
 * Other foods that could replace one item in a plan.
 * plan: [{ slot, place, items: [{ id, servings }] }], as shown on screen.
 * Each option comes with the whole new plan, so totals are never guessed.
 */
export function findSwaps(day, input, plan, slot, itemId, most = 8) {
  checkInput(input);
  const { usable } = sortFoods(day, input.dislikes ?? '');
  // Look everything up again instead of trusting numbers sent by the screen.
  const outdated = () => new PlanError('This menu has changed. Please get new options.');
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
  const meal = chosen.find((m) => m.slot === slot);
  const old = meal?.items.find((i) => i.food.id === itemId);
  if (!old) throw outdated();

  const targets = targetsFor(input, SLOTS.filter((s) => input.meals[s] === 'ackerman' && !chosen.some((m) => m.slot === s)));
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
        const next = describePlan(chosen.map((m) => (m === meal ? { ...m, items } : m)), targets);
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
