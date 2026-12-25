import assert from 'node:assert/strict';
import test from 'node:test';
import { dayFrom } from '../lib/days.mjs';
import { loadDay } from '../lib/foods.mjs';
import { makePlans, sharedDay } from '../lib/planner.mjs';
import { PLACE_CHOICES, cleanRequest } from '../lib/request.mjs';
import { fitToMe, readShare, sharePath } from '../lib/share.mjs';
import { tagsFor, withoutTag } from '../lib/tags.mjs';

// Reads the real saved menus, but never writes to them.
const DATE = '2026-12-22';
const day = await loadDay(DATE);
const HILL = { breakfast: 'hill', lunch: 'hill', dinner: 'hill', snack: 'hill' };
const { plans } = makePlans(day, cleanRequest({ calories: 2800, protein: 140, meals: { ...HILL, lunch: 'ackerman' }, dislikes: 'mushroom', goals: { fiber_g: 30 } }));
const codeOf = (path) => path.split('/').at(-1);

test('a link brings back the same foods, places and numbers', () => {
  for (const plan of plans) {
    const path = sharePath(DATE, plan);
    assert.match(path, new RegExp(`^/d/${DATE}/[a-z0-9._-]+$`));
    const shared = sharedDay(day, readShare(codeOf(path)));
    assert.equal(shared.gone, 0);
    const show = (meals) => meals.filter((m) => m.items.length).map((m) => [m.slot, m.place, m.items.map((i) => [i.id, i.servings])]);
    assert.deepEqual(show(shared.meals), show(plan.meals));
    assert.ok(Math.abs(shared.total.calories - plan.total.calories) <= 1 && Math.abs(shared.total.protein - plan.total.protein) <= 1);
  }
});

test('every place and every food on a menu fits in a link', () => {
  for (const [slug, { name }] of Object.entries(PLACE_CHOICES)) {
    const entries = day.places.find((p) => p.slug === slug)?.entries ?? [{ food: { id: 'recipe-768' } }];
    for (const { food } of entries) {
      const plan = { meals: [{ slot: 'dinner', place: name, items: [{ id: food.id, servings: 3 }] }] };
      assert.deepEqual(readShare(codeOf(sharePath(DATE, plan))), [{ slot: 'dinner', place: slug, items: [{ id: food.id, servings: 3 }] }]);
    }
  }
});

test('a link never holds goals, diets or dislikes', () => {
  const path = sharePath(DATE, plans[0]);
  for (const secret of ['2800', 'mushroom', 'fiber', 'goal']) assert.ok(!path.includes(secret), secret);
});

test('broken or made-up links are turned away', () => {
  for (const bad of ['', 'hello', 'b-nowhere.768', 'b-study', 'b-study.', 'x-study.768', 'b-study.768_b-study.768', 'b-study.9x768', 'b-study.<script>', `b-study.${Array(11).fill('768').join('.')}`]) assert.equal(readShare(bad), null, bad);
  assert.equal(sharedDay(day, [{ slot: 'lunch', place: 'the-study-at-hedrick', items: [{ id: 'recipe-99999999', servings: 1 }] }]), null);
});

test('foods that left the menu are counted, not hidden', () => {
  const meals = readShare(codeOf(sharePath(DATE, plans[0])));
  meals[0].items.push({ id: 'recipe-99999999', servings: 1 });
  assert.equal(sharedDay(day, meals).gone, 1);
});

test('"Fit to my goal" keeps the places, and your own goal, diet and dislikes', () => {
  const meals = readShare(codeOf(sharePath(DATE, plans[0])));
  const mine = cleanRequest({ calories: 2000, protein: 110, diet: 'vegetarian', dislikes: 'egg', meals: HILL });
  const wanted = fitToMe(mine, meals);
  assert.deepEqual([wanted.calories, wanted.protein, wanted.diet, wanted.dislikes, wanted.shared], [2000, 110, 'vegetarian', mine.dislikes, true]);
  assert.deepEqual(wanted.places, Object.fromEntries(meals.map((m) => [m.slot, m.place])));
  const { plans: fitted } = makePlans(day, fitToMe(cleanRequest({ calories: 2000, protein: 110, meals: HILL }), meals));
  for (const p of fitted) for (const m of p.meals.filter((x) => x.items.length)) assert.equal(m.place, PLACE_CHOICES[wanted.places[m.slot]].name);
  assert.ok(fitted.some((p) => p.caloriesOk && p.proteinOk));
});

test('one tag stands for everything from a friend, and removing it lets go of all of it', () => {
  const usual = cleanRequest({ calories: 2000, protein: 110, meals: HILL });
  const wanted = fitToMe(usual, readShare(codeOf(sharePath(DATE, plans[0]))));
  const tags = tagsFor(wanted, usual, { [wanted.likes.lunch.foods[0]]: 'A dish' });
  assert.deepEqual(tags.map((t) => t.text), ['Same places as your friend']);
  const without = withoutTag(wanted, tags[0].key, usual);
  assert.deepEqual([without.shared, without.places, without.meals, Object.values(without.likes).flatMap((l) => l.foods), without.calories], [false, {}, HILL, [], 2000]);
});

test('a saved day keeps carbs and fat for the photo of the month', () => {
  const kept = dayFrom(day, cleanRequest({ calories: 2800, protein: 140, meals: HILL }), plans[0].meals.map((m) => ({ slot: m.slot, place: m.place, items: m.items.map((i) => ({ id: i.id, servings: i.servings })) })));
  const items = kept.meals.flatMap((m) => m.items);
  assert.ok(items.length && items.every((i) => i.carbs === null || i.carbs >= 0) && items.some((i) => i.carbs > 0 && i.fat > 0));
});
