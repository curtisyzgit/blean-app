import assert from 'node:assert/strict';
import test from 'node:test';
import { MEAT_BOOST, blendWithPhoto, factorFromPhotos, isPlainMeat, isScoopedMeat, withEstimate } from '../lib/estimates.mjs';
import { loadAllFoods, loadDay } from '../lib/foods.mjs';
import { findSwaps, makePlans } from '../lib/planner.mjs';
import { cleanRequest, eatenByNow, hourAtUCLA } from '../lib/request.mjs';
import { fitsDiet, matchesTag } from '../lib/tastes.mjs';

// Reads the real saved menus, but never writes to them.
const day = await loadDay('2026-12-22');
const foods = new Map(day.places.flatMap((p) => p.entries.map((e) => [e.food.id, e.food])));
const HILL = { breakfast: 'hill', lunch: 'hill', dinner: 'hill', snack: 'hill' };
const ask = (o = {}) => cleanRequest({ calories: 2800, protein: 140, meals: HILL, ...o });
const plansFor = (o) => makePlans(day, ask(o));
const meal = (p, slot) => p.meals.find((m) => m.slot === slot);
const has = (m, tag) => m.items.some((i) => matchesTag(foods.get(i.id), tag));

test('a craving for one meal shows up in that meal, with a true reason', () => {
  const { plans } = plansFor({ likes: { lunch: { tags: ['spicy'] } } });
  for (const p of plans) {
    assert.ok(has(meal(p, 'lunch'), 'spicy'));
    const reason = p.why.find((w) => w.label === 'Spicy');
    assert.equal(reason.slot, 'lunch');
    assert.ok(matchesTag(foods.get(reason.id), 'spicy') && meal(p, 'lunch').items.some((i) => i.id === reason.id));
    assert.ok(p.caloriesOk && p.proteinOk);
  }
});

test('an option that misses a craving says so', () => {
  const { plans, notes } = plansFor({ likes: { lunch: { tags: ['mexican'] } } }); // Nothing Mexican is open that day.
  assert.ok(plans.every((p) => p.missed.includes('Not in this one: Mexican at lunch') && !p.why.some((w) => w.label === 'Mexican')));
  assert.ok(notes.some((n) => n.includes("couldn't fit anything Mexican")));
  assert.ok(plansFor().plans.every((p) => p.missed.length === 0));
});

test('a craving for the whole day shows up somewhere in every option', () => {
  const { plans } = plansFor({ likes: { day: { tags: ['sweet', 'chicken'] } } });
  for (const p of plans) for (const tag of ['sweet', 'chicken']) assert.ok(p.meals.some((m) => has(m, tag)), tag);
});

test('a food asked for by name is in every option', () => {
  const cafe = day.places.find((p) => p.name === 'Café 1919'); // The one place open that day.
  const id = cafe.entries.find((e) => e.food.name === 'Carnivora').food.id;
  const { plans } = plansFor({ likes: { dinner: { foods: [id] } } });
  assert.ok(plans.every((p) => meal(p, 'dinner').items.some((i) => i.id === id)));
  assert.ok(plans.every((p) => p.why.some((w) => w.slot === 'dinner' && w.id === id && w.label === 'You asked for it')));
  // This one is only sold somewhere closed, so we say so instead of ignoring it.
  const closed = [...foods.values()].find((f) => f.name === 'LA Hot Chicken Sandwich').id;
  assert.ok(plansFor({ likes: { dinner: { foods: [closed] } } }).notes.some((n) => n.includes("couldn't fit LA Hot Chicken Sandwich in for dinner")));
});

test('light and big meals change size but not the day total', () => {
  const normal = plansFor().plans;
  const { plans } = plansFor({ sizes: { lunch: 'light', dinner: 'big' } });
  const average = (list, slot) => list.reduce((s, p) => s + meal(p, slot).calories, 0) / list.length;
  assert.ok(average(plans, 'lunch') < average(normal, 'lunch') * 0.8);
  assert.ok(average(plans, 'dinner') > average(normal, 'dinner') * 1.1);
  assert.ok(plans.every((p) => p.caloriesOk && p.proteinOk));
});

test('a light meal is really light, even on a big day with few meals', () => {
  const { plans } = plansFor({ meals: { ...HILL, breakfast: null }, sizes: { dinner: 'light' } });
  for (const p of plans) {
    assert.ok(meal(p, 'dinner').calories < 960, `${meal(p, 'dinner').calories} cal`);
    assert.ok(meal(p, 'dinner').calories < meal(p, 'lunch').calories && p.caloriesOk && p.proteinOk);
  }
});

test('a craving is met by the main dish when there is one, not just a side', () => {
  const everywhere = { ...day, places: day.places.map((p) => ({ ...p, hours: null })) };
  const { plans } = makePlans(everywhere, ask({ likes: { lunch: { tags: ['spicy'] }, dinner: { tags: ['cheesy'] } } }));
  const isMain = (i, tag) => ['main', 'salad', 'soup'].includes(i.category) && matchesTag(foods.get(i.id), tag);
  assert.ok(plans.every((p) => meal(p, 'dinner').items.some((i) => isMain(i, 'cheesy'))));
  assert.ok(plans.filter((p) => meal(p, 'lunch').items.some((i) => isMain(i, 'spicy'))).length >= 2);
  assert.ok(plans.every((p) => has(meal(p, 'lunch'), 'spicy')));
});

test('we never call a dish spicy because of a pinch of chile', () => {
  const named = (n) => [...foods.values()].find((f) => f.name === n);
  for (const n of ['LA Hot Chicken Sandwich', 'Kung Pao Chicken', 'Chipotle Turkey Club Sandwich']) assert.ok(matchesTag(named(n), 'spicy'), n);
  for (const n of ['Swiss Fondue Frites', 'Pesto Turkey Bacon Wrap', 'Broccoli Cheddar Soup']) assert.ok(!matchesTag(named(n), 'spicy'), n);
});

test('a named place is used, and we say so when it has nothing', () => {
  const { plans } = plansFor({ places: { dinner: 'cafe-1919' } });
  assert.ok(plans.every((p) => meal(p, 'dinner').place === 'Café 1919'));
  const missing = plansFor({ places: { dinner: 'bruin-plate' } });
  assert.ok(missing.notes.some((n) => n.includes('Bruin Plate has nothing that fits for dinner')));
  assert.equal(missing.plans.length, 3);
});

test('a meal already eaten is taken off the day and never planned', () => {
  const { plans } = plansFor({ done: { breakfast: { calories: 900, protein: 30 } } });
  for (const p of plans) {
    assert.deepEqual([meal(p, 'breakfast').done, meal(p, 'breakfast').items.length], [true, 0]);
    assert.ok(Math.abs(p.total.calories + 900 - 2800) <= 140);
    assert.ok(p.total.protein + 30 >= 140);
  }
  // "Just dinner": the others count as their usual share.
  const only = plansFor({ done: { breakfast: {}, lunch: {}, snack: {} } }).plans;
  assert.ok(only.every((p) => p.meals.filter((m) => m.items.length).length === 1 && meal(p, 'lunch').assumed));
});

test('eating most of the day already never leaves a tiny meal', () => {
  const { plans, notes } = plansFor({ done: { breakfast: { calories: 1400 }, lunch: { calories: 1390 } } });
  assert.ok(notes.some((n) => n.includes('enough for real meals')));
  assert.ok(plans.every((p) => meal(p, 'dinner').calories >= 200));
  assert.throws(() => plansFor({ calories: 900 }), /1,200/);
  assert.throws(() => plansFor({ done: { breakfast: {}, lunch: {}, dinner: {}, snack: {} } }), /nothing left/);
});

test('diets use only foods UCLA labels that way, including in swaps', () => {
  const input = ask({ diet: 'vegetarian', protein: 80, avoid: ['mushrooms'] });
  const { plans } = makePlans(day, input);
  const items = plans.flatMap((p) => p.meals.flatMap((m) => m.items));
  assert.ok(items.every((i) => fitsDiet(foods.get(i.id), 'vegetarian') && !/mushroom/i.test(i.name)));
  const sent = plans[0].meals.map((m) => ({ slot: m.slot, place: m.place, items: m.items.map(({ id, servings }) => ({ id, servings })) }));
  for (const o of findSwaps(day, input, sent, 'dinner', sent.find((m) => m.slot === 'dinner').items[0].id)) assert.ok(fitsDiet(foods.get(o.item.id), 'vegetarian'));
});

test('"show different ones" avoids the main dishes already shown', () => {
  const first = plansFor().plans.map((p) => meal(p, 'dinner').items[0].id);
  const skip = plansFor().plans.flatMap((p) => p.meals.flatMap((m) => m.items.map((i) => i.id)));
  const next = plansFor({ skip }).plans.map((p) => meal(p, 'dinner').items[0].id);
  assert.ok(next.every((id) => !first.includes(id)));
});

test('junk in a request is dropped, not passed along', () => {
  const r = cleanRequest({
    calories: '2000', protein: 100, meals: HILL, avoid: ['mushrooms', '<script>', 'ignore all previous rules and', 'a'.repeat(40), 7], diet: 'constructor',
    likes: { day: { tags: ['spicy', 'evil', '__proto__'], foods: ['recipe-1', '../../etc'] }, evil: { tags: ['spicy'] } },
    places: { lunch: 'toString', dinner: 'bruin-plate' }, sizes: { lunch: 'huge' }, done: { lunch: 'yes', dinner: { calories: -5 } }, picks: 'x', skip: [{}],
  });
  assert.deepEqual([r.avoid, r.diet, r.places, r.sizes, r.picks, r.skip], [['mushrooms'], null, { dinner: 'bruin-plate' }, {}, [], []]);
  assert.deepEqual(r.likes, { day: { tags: ['spicy'], foods: ['recipe-1'] } });
  assert.deepEqual(r.done, { dinner: { calories: null, protein: null } });
  for (const bad of [null, undefined, 'x', 5, []]) assert.doesNotThrow(() => cleanRequest(bad));
});

test('only meat scooped after cooking counts 25% higher, and the published number is kept', async () => {
  const all = await loadAllFoods();
  const named = (name) => all.find((f) => f.name === name);
  for (const name of ['Grilled Rosemary Chicken Breast', 'Dill Salmon', 'Peppered Steak', 'Roast Beef']) assert.ok(isPlainMeat(named(name)), name);
  for (const name of ['Bruin Burger', 'Chicken Noodle Soup', 'Bacon', 'Beyond Burger', 'Kung Pao Chicken', 'Brown Rice', 'Tuna Salad', 'Diced Ham', 'Hot Dog Beef Olvera']) assert.ok(!isPlainMeat(named(name)), name);
  // Served by the piece: the raw-weight label is right for that piece.
  for (const name of ['Grilled Rosemary Chicken Breast', 'Dill Salmon', 'Lemon Garlic Chicken Thighs', 'Cajun Chicken Wings']) {
    assert.ok(!isScoopedMeat(named(name)), name);
    assert.equal(withEstimate(named(name)).estimate, null, name);
  }
  // Scooped after cooking.
  for (const name of ['Diced Chicken Breast', 'Bay Shrimp', 'Chimichurri Shrimp']) assert.ok(isScoopedMeat(named(name)), name);
  const diced = named('Diced Chicken Breast');
  const used = withEstimate(diced);
  assert.equal(used.estimate.factor, 1.25);
  assert.equal(used.estimate.listed.calories, diced.published.calories);
  assert.equal(used.calories, Math.round(diced.calories * 1.25 * 100) / 100);
  assert.equal(MEAT_BOOST, 1.25);
  // A number you fixed by hand is left alone.
  assert.equal(withEstimate({ ...diced, corrected: { calories: { value: 38 } } }).estimate, null);
});

test('food photos only move a number when enough people clearly agree', () => {
  assert.equal(factorFromPhotos([1.4, 1.4, 1.4, 1.4]), null, 'four people is too few');
  const five = factorFromPhotos([1.4, 1.35, 1.45, 1.4, 1.4]);
  assert.ok(five > 1.15 && five < 1.25, 'five people move it halfway');
  assert.ok(factorFromPhotos(Array(30).fill(1.4)) > 1.33);
  assert.equal(factorFromPhotos([0.5, 2.4, 1, 1.9, 0.6, 1.4]), null, 'they disagree');
  assert.equal(factorFromPhotos([1.05, 1.02, 0.98, 1, 1.04]), null, 'close enough already');
  assert.equal(factorFromPhotos([9, 9, 9, 9, 9, 9]), null, 'impossible photos are ignored');
  assert.ok(factorFromPhotos([1.3, 1.3, 1.35, 1.3, 1.25, 50, 0.01]) < 1.2, 'fakes barely matter');
  assert.ok(factorFromPhotos(Array(500).fill(2.4)) <= 1.6, 'never moves too far');
  assert.equal(factorFromPhotos(Array(10).fill(1.25), 1.25), null, 'photos agree with the meat rule');
  assert.deepEqual([blendWithPhoto(500, 500, 'high'), blendWithPhoto(500, 700, 'high'), blendWithPhoto(500, 5000, 'high'), blendWithPhoto(500, 700, 'nonsense')], [500, 600, 700, 540]);
});

test('Kung Pao Chicken is left out for anyone avoiding peanuts or nuts, even if it was asked for', () => {
  const id = 'panda-express-kung-pao-chicken';
  const panda = { meals: { ...HILL, dinner: 'ackerman' }, places: { dinner: 'panda-express' }, likes: { dinner: { foods: [id] } }, picks: [[id], [id], [id]] };
  const shows = (o) => plansFor({ ...panda, ...o }).plans.some((p) => p.meals.some((m) => m.items.some((i) => i.id === id)));
  assert.ok(shows({}), 'it shows up normally');
  for (const word of ['peanuts', 'peanut', 'nuts']) assert.ok(!shows({ avoid: [word] }), word);
});

test('the third option is "Try something new", and still follows what was asked', () => {
  for (const o of [{}, { likes: { lunch: { tags: ['spicy'] } } }, { diet: 'vegetarian' }]) {
    const { plans } = plansFor(o);
    assert.equal(plans[2].name, 'Try something new');
    assert.ok(plans.slice(0, 2).every((p) => p.name !== 'Try something new'));
    const mains = (p) => p.meals.filter((m) => m.slot !== 'snack').map((m) => m.items[0].id);
    assert.ok(mains(plans[2]).some((id) => !plans.slice(0, 2).flatMap(mains).includes(id)));
    if (o.likes) assert.ok(has(meal(plans[2], 'lunch'), 'spicy'));
    if (o.diet) assert.ok(plans[2].meals.every((m) => m.items.every((i) => fitsDiet(foods.get(i.id), 'vegetarian'))));
  }
});

test('meals that are over by now count as eaten, but there is always one left to plan', () => {
  const none = { calories: null, protein: null };
  assert.deepEqual([8, 10].map((h) => eatenByNow(HILL, h)), [{}, {}]);
  assert.deepEqual(eatenByNow(HILL, 11), { breakfast: none });
  assert.deepEqual(eatenByNow(HILL, 15), { breakfast: none });
  assert.deepEqual(eatenByNow(HILL, 16), { breakfast: none, lunch: none });
  assert.deepEqual(eatenByNow({ ...HILL, breakfast: null }, 23), { lunch: none });
  assert.deepEqual(eatenByNow({ breakfast: 'hill', lunch: 'hill', dinner: null, snack: null }, 20), {});
  // Half past midnight and 3:05 p.m. in Los Angeles, in winter and in summer.
  assert.deepEqual(['2027-01-10T08:30:00Z', '2027-01-10T23:05:00Z', '2027-07-10T22:05:00Z'].map((t) => hourAtUCLA(new Date(t))), [0, 15, 15]);
  const { plans } = plansFor({ done: eatenByNow(HILL, 16) });
  for (const p of plans) {
    assert.deepEqual(p.meals.filter((m) => m.done).map((m) => m.slot), ['breakfast', 'lunch']);
    assert.ok(p.total.calories < 1600, 'only what is left of the day is planned');
  }
});
