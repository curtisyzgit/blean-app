import assert from 'node:assert/strict';
import test from 'node:test';
import { loadDay } from '../lib/foods.mjs';
import { nameOptions } from '../lib/names.mjs';
import { findSwaps, makePlans } from '../lib/planner.mjs';
import { ask, isTrue } from './names.mjs';

test('a size they chose themselves is never contradicted', async () => {
  const { plans } = makePlans(await loadDay('2026-12-22'), ask({ sizes: { lunch: 'light', dinner: 'big' } }));
  assert.ok(plans.every((p) => !/^(Big|Bigger|Light|Lighter) (lunch|dinner)$/.test(p.name)));
});

test('after a swap, names stay unless they stopped being true', async () => {
  const day = await loadDay('2026-12-22');
  const request = ask();
  const { plans } = makePlans(day, request);
  const before = plans.map((p) => p.name);
  assert.deepEqual(nameOptions(plans, request, before), before);
  let changed = 0;
  for (const m of plans[0].meals) {
    for (const i of m.items) {
      for (const o of findSwaps(day, request, plans[0].meals, m.slot, i.id)) {
        const after = [o.plan, plans[1], plans[2]];
        const names = nameOptions(after, request, before);
        const named = after.map((p, n) => ({ ...p, name: names[n] }));
        assert.equal(new Set(names).size, 3);
        named.forEach((p, n) => {
          assert.ok(isTrue(named, n), p.name);
          if (names[n] !== before[n]) changed++;
        });
      }
    }
  }
  assert.ok(changed > 0); // Otherwise this test isn't testing anything.
});
