import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { classify } from '../lib/classify.mjs';
import { makeDislikeCheck, parseDislikes } from '../lib/dislikes.mjs';
import { addFood, loadAllFoods, loadDay, resetFood, saveChanges } from '../lib/foods.mjs';
import { findSwaps, makePlans, portionChoices, whyNotUsable } from '../lib/planner.mjs';

// Work on a copy, so tests never touch the real data.
const real = join(import.meta.dirname, '..', 'data');
const dir = await mkdtemp(join(tmpdir(), 'blean-'));
for (const f of ['menus/2026-12-22', 'originals', 'ingredients', 'restaurants']) await cp(join(real, f), join(dir, f), { recursive: true });
await writeFile(join(dir, 'corrections.json'), '[]\n');
await writeFile(join(dir, 'custom-foods.json'), '[]\n');
process.env.BLEAN_DATA = dir;

const DATE = '2026-12-22';
const HILL = { breakfast: 'hill', lunch: 'hill', dinner: 'hill', snack: 'hill' };
const ACKERMAN_LUNCH = { ...HILL, lunch: 'ackerman' };
const ask = (o = {}) => ({ calories: 2800, protein: 140, dislikes: '', meals: HILL, goals: {}, ...o });
const allFoods = (day) => new Map(day.places.flatMap((p) => p.entries.map((e) => [e.food.id, e.food])));
const withoutAckerman = (day) => ({ ...day, places: day.places.filter((p) => p.area !== 'ackerman') });
const find = async (id) => allFoods(await loadDay(DATE)).get(id);

const SHARE_OF_LUNCH = 0.34;
function checkPlans(day, input) {
  const { plans, gaps } = makePlans(day, input);
  const foods = allFoods(day);
  const isDisliked = makeDislikeCheck(parseDislikes(input.dislikes));
  assert.equal(plans.length, 3);
  for (const plan of plans) {
    let calories = 0;
    let protein = 0;
    for (const meal of plan.meals) {
      let plate = 0;
      for (const i of meal.items) {
        const food = foods.get(i.id);
        // Recompute straight from the stored food, not from the plan's own sums.
        calories += food.calories * i.servings;
        protein += food.protein_g * i.servings;
        assert.ok(Number.isInteger(i.servings) && i.servings >= 1);
        assert.equal(isDisliked(food), null, `${food.name} is disliked`);
        assert.equal(whyNotUsable(food), null, food.name);
        if (food.category !== 'drink') plate += i.total_oz ?? 4;
      }
      assert.ok(plate <= 26.2, `${meal.slot} is ${plate}oz`);
      assert.ok(meal.items.length <= 6);
      assert.equal(new Set(meal.items.map((i) => i.id)).size, meal.items.length);
    }
    assert.ok(Math.abs(calories - plan.total.calories) < 0.1);
    assert.ok(Math.abs(protein - plan.total.protein) < 0.1);
    const reached = calories + (gaps.length ? input.calories * SHARE_OF_LUNCH : 0);
    assert.equal(plan.caloriesOk, Math.abs(Math.round(reached * 10) / 10 - input.calories) <= input.calories * 0.05);
  }
  return plans;
}

test('2,800 calories: three different, realistic plans that hit both targets', async () => {
  const day = await loadDay(DATE);
  for (const protein of [100, 140, 180]) {
    const plans = checkPlans(day, ask({ protein }));
    assert.ok(plans.every((p) => p.caloriesOk && p.proteinOk), `protein ${protein}`);
    for (const p of plans) {
      const items = p.meals.flatMap((m) => m.items);
      for (const c of ['snack', 'dessert']) assert.ok(items.filter((i) => i.category === c).length <= 1, `too many ${c}s`);
    }
    for (const slot of ['breakfast', 'lunch', 'dinner']) {
      const mains = plans.map((p) => p.meals.find((m) => m.slot === slot).items[0].id);
      assert.equal(new Set(mains).size, 3, `${slot} mains repeat`);
    }
  }
});

test('totals, portions and dislikes hold for many different people', async () => {
  const day = await loadDay(DATE);
  for (const calories of [1500, 2000, 2400, 2800, 3500]) {
    for (const dislikes of ['', 'fish, mushrooms', 'pork; beef', 'dairy']) {
      checkPlans(day, ask({ calories, protein: Math.round(calories * 0.045), dislikes }));
    }
  }
});

test('an impossible target is reported, not hidden', async () => {
  const { plans } = makePlans(await loadDay(DATE), ask({ calories: 6000, protein: 400 }));
  assert.ok(plans.some((p) => !p.caloriesOk || !p.proteinOk));
  assert.throws(() => makePlans({ date: DATE, places: [] }, ask()), /isn't enough food/);
  assert.throws(() => makePlans({ date: DATE, places: [] }, ask({ calories: NaN })), /calories between/);
});

test('Ackerman lunch without a menu leaves a gap instead of inventing food', async () => {
  const day = withoutAckerman(await loadDay(DATE));
  const { plans, gaps, notes } = makePlans(day, ask({ meals: ACKERMAN_LUNCH }));
  assert.deepEqual(gaps, ['lunch']);
  assert.ok(notes.some((n) => n.includes('no Ackerman menu')));
  assert.ok(plans.every((p) => p.meals[1].gap && p.meals[1].items.length === 0));
});

test('every swap is a real, allowed food and its new totals add up', async () => {
  const full = await loadDay(DATE);
  const foods = allFoods(full);
  for (const [day, input] of [
    [full, ask({ dislikes: 'mushrooms, pork' })], [full, ask({ meals: ACKERMAN_LUNCH })], [withoutAckerman(full), ask({ meals: ACKERMAN_LUNCH })],
  ]) {
    const isDisliked = makeDislikeCheck(parseDislikes(input.dislikes));
    const plan = makePlans(day, input).plans[0];
    const sent = plan.meals.filter((m) => !m.gap).map((m) => ({ slot: m.slot, place: m.place, items: m.items.map(({ id, servings }) => ({ id, servings })) }));
    const inPlan = new Set(sent.flatMap((m) => m.items.map((i) => i.id)));
    for (const meal of sent) {
      for (const { id } of meal.items) {
        const options = findSwaps(day, input, sent, meal.slot, id);
        assert.ok(options.length > 0, `no swaps for ${foods.get(id).name}`);
        for (const o of options) {
          const food = foods.get(o.item.id);
          assert.ok(!inPlan.has(o.item.id) && !isDisliked(food) && !whyNotUsable(food), food.name);
          const place = day.places.find((p) => p.name === meal.place);
          assert.ok(place.entries.some((e) => e.food.id === o.item.id), 'served at the same place');
          const items = o.plan.meals.flatMap((m) => m.items);
          assert.ok(!items.some((i) => i.id === id), 'the old food is gone');
          assert.ok(Math.abs(items.reduce((s, i) => s + foods.get(i.id).calories * i.servings, 0) - o.plan.total.calories) < 0.1);
          assert.ok(Math.abs(items.reduce((s, i) => s + foods.get(i.id).protein_g * i.servings, 0) - o.plan.total.protein) < 0.1);
        }
      }
    }
    assert.throws(() => findSwaps(day, input, [{ slot: 'dinner', place: 'Nowhere', items: [] }], 'dinner', 'x'), /menu has changed/);
    assert.throws(() => findSwaps(day, input, sent, 'dinner', 'recipe-0'), /menu has changed/);
  }
});

test('swapping away a salad also removes its dressing', async () => {
  const day = await loadDay(DATE);
  const plan = [{ slot: 'dinner', place: 'Café 1919', items: [{ id: 'recipe-634', servings: 1 }, { id: 'recipe-119', servings: 1 }] }];
  const options = findSwaps(day, ask(), plan, 'dinner', 'recipe-634', 50);
  const sandwich = options.find((o) => o.item.category === 'main');
  const salad = options.find((o) => o.item.category === 'salad');
  assert.deepEqual(sandwich.removed, ['Balsamic Vinaigrette']);
  assert.equal(sandwich.plan.meals[0].items.length, 1);
  assert.equal(salad.plan.meals[0].items.length, 2);
});

test('Caesar dressing goes on Caesar salads only', async () => {
  const day = await loadDay(DATE);
  for (let calories = 2000; calories <= 3200; calories += 200) {
    for (const plan of makePlans(day, ask({ calories, protein: 110 })).plans) {
      for (const { items } of plan.meals) {
        const salad = items.find((i) => i.category === 'salad');
        const dressing = items.find((i) => i.category === 'dressing');
        if (salad && dressing) assert.equal(/caesar/i.test(salad.name), /caesar/i.test(dressing.name), `${salad.name} with ${dressing.name}`);
      }
    }
  }
});

test('dislikes match related foods but not lookalike words', () => {
  const food = (name, ingredients = [], tags = []) => ({ name, ingredients, tagged_allergens: tags, allergens: null, missingAllergens: [] });
  const check = (words, ...f) => makeDislikeCheck(parseDislikes(words))(food(...f));
  assert.ok(check('no mushrooms', 'Mushroom Rice'));
  assert.ok(check('Seafood', 'Cucumber Dill & Salmon Salad'));
  assert.ok(check('pork', 'Pasta', ['Sauce: [ Bacon Bits (SMOKED), Cream ]']));
  assert.ok(check('eggs', 'Muffin', [], ['Eggs']));
  assert.ok(check('jalapeno', 'Jalapeño Chips'));
  assert.ok(check('tomatoes', 'Tomato Soup'));
  assert.equal(check('ham', 'Hamburger'), null);
  assert.equal(check('egg', 'Eggplant Parmesan'), null);
  assert.equal(check('beef', 'Chips', ['Seasoning (BEEF FLAVOR)']), null);
});

test('small servings are combined into a sensible amount', () => {
  assert.deepEqual(portionChoices({ category: 'fruit', serving_size: '1oz' }, true), [3, 4, 5, 6]);
  assert.deepEqual(portionChoices({ category: 'main', serving_size: '4oz' }, true), [1, 2]);
  assert.deepEqual(portionChoices({ category: 'main', serving_size: '4oz' }, false), [1]);
  assert.deepEqual(portionChoices({ category: 'salad', serving_size: '11oz' }, true), [1]);
});

test('sorts foods into sensible categories', () => {
  const v = { serving_size: '5oz', calories: 200, protein_g: 5 };
  assert.equal(classify('Fish & Chips', 'Fries', v), 'main');
  assert.equal(classify('Oatmeal Raisin Cookie', 'SIDES', v), 'dessert');
  assert.equal(classify('Granny Smith Apple', 'SIDES', v), 'fruit');
  assert.equal(classify('Sweet Potato Fries', 'The Grill', v), 'side');
  assert.equal(classify('Pepperoni', 'PIZZETTE', v), 'main');
});

test('changes are stored apart from the original and can be undone', async () => {
  const id = 'recipe-3716'; // BBQ Chicken Salad: published calories don't add up
  const file = join(dir, 'originals', id, `${DATE}.json`);
  const before = await readFile(file, 'utf8');
  assert.ok(whyNotUsable(await find(id)));

  await saveChanges(id, { calories: '664', protein_g: '36.64' }, 'Adds up to 664');
  let food = await find(id);
  assert.equal(food.calories, 664);
  assert.equal(food.published.calories, 1187);
  assert.deepEqual(Object.keys(food.corrected), ['calories']);
  assert.equal(whyNotUsable(food), null);

  await resetFood(id);
  food = await find(id);
  assert.equal(food.calories, 1187);
  assert.equal(await readFile(file, 'utf8'), before);
  assert.equal(JSON.parse(await readFile(join(dir, 'corrections.json'), 'utf8')).length, 2, 'history is kept');
});

test('bad input is refused', async () => {
  await assert.rejects(saveChanges('recipe-3716', { calories: '-5' }), /between 0/);
  await assert.rejects(saveChanges('recipe-3716', { calories: '' }), /enter a number/);
  await assert.rejects(saveChanges('recipe-3716', { source_url: 'x' }), /can't be changed/);
  await assert.rejects(saveChanges('../../etc', { calories: 5 }), /doesn't exist/);
  await assert.rejects(addFood({ name: 'X', place: 'Y', area: 'hill', meals: [] }), /at least one meal/);
});

test('an added food shows up in plans, and saving at once loses nothing', async () => {
  const lunch = { place: 'Test Grill', area: 'ackerman', meals: ['lunch'], category: 'main', serving_size: '10oz', carbs_g: 70, fat_g: 28, allergens: '', source_url: '' };
  const added = await Promise.all([1, 2, 3, 4].map((n) => addFood({ ...lunch, name: `Test Plate ${n}`, calories: 700 + n * 10, protein_g: 45 })));
  const day = await loadDay(DATE);
  assert.ok(added.every(([f]) => allFoods(day).has(f.item)));
  const plans = checkPlans(day, ask({ meals: ACKERMAN_LUNCH }));
  assert.ok(plans.every((p) => p.meals.find((m) => m.slot === 'lunch').place === 'Test Grill'));
  assert.ok(plans.every((p) => p.caloriesOk && p.proteinOk));
});

test('Panda Express lunches are real bowls and plates, labeled as not taking meal swipes', async () => {
  const day = await loadDay(DATE);
  const panda = day.places.find((p) => p.name === 'Panda Express');
  day.places = day.places.filter((p) => p.area !== 'ackerman' || p === panda);
  const bases = new Set(panda.entries.filter((e) => e.base).map((e) => e.food.id));
  for (const input of [ask({ meals: ACKERMAN_LUNCH }), ask({ meals: ACKERMAN_LUNCH, calories: 2000, protein: 100, dislikes: 'shrimp, beef' })]) {
    const plans = checkPlans(day, input);
    for (const p of plans) {
      assert.ok(p.caloriesOk && p.proteinOk);
      const lunch = p.meals.find((m) => m.slot === 'lunch');
      assert.equal(lunch.place, 'Panda Express');
      assert.equal(lunch.noMealSwipes, true);
      assert.equal(lunch.status, 'closed', "UCLA lists it as closed on this date");
      assert.equal(lunch.items.filter((i) => bases.has(i.id)).length, 1);
      assert.ok([1, 2].includes(lunch.items.filter((i) => i.category === 'main').length));
      assert.ok(p.meals.filter((m) => m.slot !== 'lunch').every((m) => !m.noMealSwipes));
    }
    // Rice can only be swapped for another base, never for an egg roll.
    const plan = plans[0].meals.map((m) => ({ slot: m.slot, place: m.place, items: m.items.map(({ id, servings }) => ({ id, servings })) }));
    const base = plan.find((m) => m.slot === 'lunch').items.find((i) => bases.has(i.id));
    const options = findSwaps(day, input, plan, 'lunch', base.id);
    assert.ok(options.length > 0 && options.every((o) => bases.has(o.item.id)));
  }
});

test('restaurant foods keep their official numbers and link, and can be corrected', async () => {
  const id = 'panda-express-the-original-orange-chicken';
  const food = await find(id);
  assert.deepEqual([food.calories, food.protein_g, food.carbs_g, food.fat_g], [560, 19, 63, 25]);
  assert.match(food.source_url, /^https:\/\/www\.pandaexpress\.com\//);
  await saveChanges(id, { protein_g: '20', category: 'main' }, 'test');
  const changed = await find(id);
  assert.deepEqual([changed.protein_g, changed.published.protein_g, Object.keys(changed.corrected)], [20, 19, ['protein_g']]);
  await resetFood(id);

  const all = (await loadAllFoods()).filter((f) => f.id.startsWith('panda-express-'));
  assert.equal(all.length, 34);
  assert.ok(all.every((f) => f.source_url && f.calories !== null && f.allergens === null));
});

test('a Taco Bell food added by hand lands at Taco Bell with its label', async () => {
  const [added] = await addFood({ name: 'Test Taco', place: 'Taco Bell', meals: ['lunch'], category: 'main', serving_size: '5oz', calories: 400, protein_g: 20, carbs_g: 40, fat_g: 17, allergens: '', source_url: '' });
  const place = (await loadDay(DATE)).places.find((p) => p.name === 'Taco Bell');
  assert.ok(place.entries.some((e) => e.food.id === added.item));
  assert.equal(place.acceptsMealSwipes, false);
  assert.equal(place.area, 'ackerman');
});

test('skipped meals are left out and the other meals make up the calories', async () => {
  const day = await loadDay(DATE);
  for (const meals of [{ ...HILL, breakfast: null }, { ...HILL, snack: null }, { ...HILL, lunch: null }, { ...HILL, breakfast: null, snack: null }]) {
    const having = Object.keys(meals).filter((s) => meals[s]);
    for (const p of checkPlans(day, ask({ meals }))) {
      assert.deepEqual(p.meals.map((m) => m.slot), having);
      assert.ok(p.caloriesOk && p.proteinOk);
    }
  }
  assert.throws(() => makePlans(day, ask({ meals: { ...HILL, lunch: null, dinner: null } })), /at least two meals/);
  assert.throws(() => makePlans(day, ask({ meals: { ...HILL, dinner: 'mars' } })), /having dinner/);
});

test('each meal comes from the place you chose', async () => {
  const day = await loadDay(DATE);
  const area = new Map(day.places.map((p) => [p.name, p.area]));
  const meals = { breakfast: 'hill', lunch: 'hill', dinner: 'ackerman', snack: 'ackerman' };
  const { plans } = makePlans(day, ask({ meals }));
  for (const p of plans) for (const m of p.meals) assert.equal(m.gap ? 'ackerman' : area.get(m.place), meals[m.slot], m.slot);
});

test('optional goals are added up from the foods and reported honestly', async () => {
  const day = await loadDay(DATE);
  const foods = allFoods(day);
  const goals = { carbs_g: 315, fat_g: 103, fiber_g: 34, added_sugar_g: 40, saturated_fat_g: 34 };
  const plans = checkPlans(day, ask({ goals }));
  for (const p of plans) {
    for (const g of p.goals) {
      const items = p.meals.flatMap((m) => m.items);
      const total = items.reduce((s, i) => s + (foods.get(i.id)[g.key] ?? 0) * i.servings, 0);
      assert.ok(Math.abs(total - g.total) < 0.1, g.key);
      const met = { fiber_g: g.total >= 34, added_sugar_g: g.total <= 40, saturated_fat_g: g.total <= 34 }[g.key] ?? Math.abs(g.total - g.target) <= g.target * 0.1;
      assert.equal(g.ok, met, g.key);
    }
    assert.ok(p.caloriesOk && p.proteinOk && p.goals.every((g) => g.ok));
  }
  // Watching nothing extra must not change anything.
  assert.ok(checkPlans(day, ask()).every((p) => p.goals.length === 0));
  const impossible = makePlans(day, ask({ goals: { fiber_g: 100 } })).plans;
  assert.ok(impossible.every((p) => !p.goals[0].ok));
  assert.throws(() => makePlans(day, ask({ goals: { carbs_g: 100, fat_g: 40 } })), /add up to about/);
  assert.throws(() => makePlans(day, ask({ goals: { fiber_g: -1 } })), /between 0 and/);
  // Panda doesn't publish added sugar, so it must be unknown, never 0.
  assert.equal(foods.get('panda-express-the-original-orange-chicken').added_sugar_g, null);
  assert.equal(foods.get('panda-express-the-original-orange-chicken').fiber_g, 1);
});
