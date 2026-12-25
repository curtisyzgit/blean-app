// Short names that say how the three options differ, like "Big lunch" or "Pizza dinner".
// Normal code, no AI: every name is checked against the food really in that option.

const MAX_NAME = 15; // letters, so three of them fit across a phone
export const NEW = 'Try something new'; // The third option, which leans towards smaller places and less common dishes.
const CLEARLY = 0.15; // a meal has to be this much bigger or smaller than in the others
const LEAST_GAP = 80; // and by at least this many calories

// What a craving is called in front of a meal. In this order, the first one that fits is used.
const FOODS = {
  pizza: 'Pizza', burger: 'Burger', noodles: 'Noodle', seafood: 'Seafood', soup: 'Soup', sandwich: 'Sandwich', salad: 'Salad',
  mexican: 'Mexican', beef: 'Beef', chicken: 'Chicken', turkey: 'Turkey', rice: 'Rice',
};
const CRAVINGS = { spicy: 'Spicy', cheesy: 'Cheesy', crispy: 'Crispy', fresh: 'Fresh', asian: 'Asian', italian: 'Italian', ...FOODS };

const real = (plan) => plan.meals.filter((m) => !m.gap);
const mealIn = (plan, slot) => real(plan).find((m) => m.slot === slot);
/** What a meal is mostly about: its first food, plus any other main dish. */
const mains = (meal) => meal.items.filter((i, n) => n === 0 || i.category === 'main');
// A flatbread with an Italian name can look like both. Pizza is the safer word.
const has = (item, tag) => (tag === 'turkey' ? /\bturkey\b/i.test(item.name) : item.tags.includes(tag) && !(tag === 'sandwich' && item.tags.includes('pizza')));
const mealHas = (meal, tag) => Boolean(meal) && mains(meal).some((i) => has(i, tag));
/** Whether a meal is about this food in one option, and has none of it in the others. */
const onlyHere = (meal, tag, others) => has(meal.items[0], tag) && !others.some((o) => mealHas(mealIn(o, meal.slot), tag));
/** "Caprese Sandwich" is still clear as "Caprese". */
const shortDish = (name) => (name.length <= MAX_NAME ? name : name.replace(/ (sandwich|salad|pizza)$/i, ''));

/** Every true name for one option, best first. All of them are false for the others. */
function namesThatFit(plan, others, { likes = {}, sizes = {} }) {
  const names = [];
  const meals = real(plan);
  const lunchAndDinner = meals.filter((m) => m.slot === 'lunch' || m.slot === 'dinner');

  // 1. Something they asked for that only this option has.
  for (const [scope, { tags }] of Object.entries(likes)) {
    for (const tag of tags.filter((t) => CRAVINGS[t])) {
      for (const m of meals.filter((x) => x.slot !== 'snack' && (scope === 'day' || x.slot === scope))) {
        if (onlyHere(m, tag, others)) names.push(`${CRAVINGS[tag]} ${m.slot}`);
      }
    }
  }

  // 2. A meal that's clearly bigger or smaller than in both of the others. Skipped when they
  // chose that meal's size themselves, because "Big dinner" would sound like we ignored them.
  const full = meals.filter((m) => m.slot !== 'snack');
  const usual = full.reduce((s, m) => s + m.calories, 0) / (full.length || 1);
  const bigger = [];
  const abit = []; // Smaller differences, kept for when nothing better fits.
  for (const m of meals.filter((x) => !sizes[x.slot])) {
    const theirs = others.map((o) => mealIn(o, m.slot)?.calories);
    if (!theirs.length || theirs.includes(undefined)) continue;
    const [least, most] = [Math.min(...theirs), Math.max(...theirs)];
    const [over, under] = [m.calories - most, least - m.calories];
    // "Big" and "Light" should also look right next to the rest of the same day.
    if (over >= Math.max(LEAST_GAP, most * CLEARLY) && (m.slot === 'snack' || m.calories >= usual * 0.85)) bigger.push({ by: m.calories / most, m, name: `Big ${m.slot}` });
    else if (under >= Math.max(LEAST_GAP, least * CLEARLY) && m.calories <= usual) bigger.push({ by: least / Math.max(1, m.calories), m, name: `Light ${m.slot}` });
    else if (over >= 30) abit.push(`Bigger ${m.slot}`);
    else if (under >= 30) abit.push(`Lighter ${m.slot}`);
  }
  bigger.sort((a, b) => b.by - a.by);
  names.push(...bigger.filter((d) => d.m.slot !== 'snack').map((d) => d.name));

  // 3. What stands out about the food.
  for (const [tag, word] of Object.entries(FOODS)) {
    for (const m of [...lunchAndDinner].reverse()) {
      if (onlyHere(m, tag, others)) names.push(`${word} ${m.slot}`);
    }
  }
  if (others.every((o) => plan.total.protein >= o.total.protein + 15)) names.push('High protein');
  const sweet = (p) => real(p).some((m) => m.items.some((i) => i.category === 'dessert'));
  if (sweet(plan) && !others.some(sweet)) names.push('With dessert');
  const oneStop = (p) => real(p).length > 1 && new Set(real(p).map((m) => m.place)).size === 1;
  if (oneStop(plan) && !others.some(oneStop)) names.push('One stop');

  // 4. Snacks and smaller differences say less, so they come after the food.
  names.push(...bigger.filter((d) => d.m.slot === 'snack').map((d) => d.name));
  const inOthers = new Set(others.flatMap((o) => real(o).flatMap((m) => m.items.map((i) => shortDish(i.name)))));
  names.push(...[...lunchAndDinner, ...full].map((m) => shortDish(m.items[0].name)).filter((n) => !inOthers.has(n)), ...abit);

  // 5. Any other food that only this option has.
  names.push(...[...lunchAndDinner, ...meals].flatMap((m) => m.items).filter((i) => i.category !== 'dressing' && /^[\p{L}' -]+$/u.test(i.name) && !inOthers.has(shortDish(i.name))).map((i) => `With ${i.name}`));
  return names.filter((n) => n.length <= MAX_NAME);
}

/**
 * One name for each option. before: the names showing now, which stay for as long as
 * they're still true, so a swap doesn't shuffle them around.
 */
export function nameOptions(plans, request = {}, before = []) {
  const fits = plans.map((p, n) => namesThatFit(p, plans.filter((_, i) => i !== n), request));
  // Only when it has a main dish the other two don't.
  const elsewhere = new Set(plans.slice(0, 2).flatMap((p) => real(p).map((m) => m.items[0].id)));
  if (plans.length === 3 && real(plans[2]).some((m) => m.slot !== 'snack' && !elsewhere.has(m.items[0].id))) fits[2] = [NEW];
  const names = plans.map((_, n) => (fits[n].includes(before[n]) ? before[n] : null));
  return names.map((kept, n) => {
    names[n] = kept ?? fits[n].find((name) => !names.includes(name)) ?? `Option ${n + 1}`;
    return names[n];
  });
}
