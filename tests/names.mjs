// Shared by the name tests. Each date has its own file, because planning is slow and Node runs files side by side.
import assert from 'node:assert/strict';
import test from 'node:test';
import { loadDay } from '../lib/foods.mjs';
import { NEW } from '../lib/names.mjs';
import { makePlans } from '../lib/planner.mjs';
import { cleanRequest } from '../lib/request.mjs';

// Reads the real saved menus, but never writes to them.
const HILL = { breakfast: 'hill', lunch: 'hill', dinner: 'hill', snack: 'hill' };
export const ask = (o = {}) => cleanRequest({ calories: 2800, protein: 140, meals: HILL, ...o });
const REQUESTS = {
  plain: {}, spicy: { likes: { day: { tags: ['spicy'] } } }, 'no breakfast': { meals: { ...HILL, breakfast: null } }, 'light lunch': { sizes: { lunch: 'light' } },
  vegetarian: { diet: 'vegetarian' }, 'already ate': { done: { breakfast: { calories: 350, protein: 10 } } }, low: { calories: 1600, protein: 100 }, high: { calories: 3800, protein: 220 },
  ackerman: { meals: { ...HILL, lunch: 'ackerman' } }, 'two meals': { meals: { breakfast: null, lunch: 'hill', dinner: 'hill', snack: null } },
};
const calories = (p, slot) => p.meals.find((m) => m.slot === slot && !m.gap)?.calories;

/** Checks a name against the numbers and foods, without using the code that made it. */
export function isTrue(plans, n) {
  const { name, meals, total } = plans[n];
  const others = plans.filter((_, i) => i !== n);
  const size = /^(Big|Bigger|Light|Lighter) (breakfast|lunch|dinner|snack)$/.exec(name);
  if (name === NEW) return n === 2 && meals.some((m) => !m.gap && m.slot !== 'snack' && !others.some((o) => o.meals.some((x) => x.items[0]?.id === m.items[0].id)));
  if (size) return others.every((o) => (size[1].startsWith('Big') ? calories(plans[n], size[2]) > calories(o, size[2]) : calories(plans[n], size[2]) < calories(o, size[2])));
  if (name === 'High protein') return others.every((o) => total.protein > o.total.protein);
  if (name === 'With dessert') return meals.some((m) => m.items.some((i) => i.category === 'dessert'));
  if (name === 'One stop') return new Set(meals.filter((m) => !m.gap).map((m) => m.place)).size === 1;
  const has = (p, food) => p.meals.some((m) => m.items.some((i) => i.name === food));
  if (name.startsWith('With ')) return has(plans[n], name.slice(5)) && !others.some((o) => has(o, name.slice(5)));
  const food = /^(\w+) (breakfast|lunch|dinner)$/.exec(name);
  const tag = food && { noodle: 'noodles' }[food[1].toLowerCase()] || food?.[1].toLowerCase();
  if (food) return meals.find((m) => m.slot === food[2]).items.slice(0, 1).some((i) => i.tags.includes(tag) || i.name.toLowerCase().includes(tag));
  return meals.some((m) => m.items.some((i) => i.name.startsWith(name))) || name === `Option ${n + 1}`;
}

/** Names three options for every kind of request on these dates, and checks each name. */
export const checkNames = (dates) => test(`option names are short, true and all different: ${dates.join(', ')}`, async () => {
  let plain = 0;
  for (const date of dates) {
    const day = await loadDay(date);
    for (const [kind, o] of Object.entries(REQUESTS)) {
      const { plans } = makePlans(day, ask(o));
      assert.equal(new Set(plans.map((p) => p.name)).size, 3, `${date} ${kind}`);
      plans.forEach((p, n) => {
        assert.ok(p.name.length <= 15 || p.name === NEW, p.name);
        assert.ok(isTrue(plans, n), `${date} ${kind}: ${p.name}`);
        if (p.name.startsWith('Option')) plain++;
      });
    }
  }
  assert.ok(plain <= dates.length, `${plain} had no real name`); // At most about 1 in 30.
});
