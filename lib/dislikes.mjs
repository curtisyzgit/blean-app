// Finds foods to leave out. When in doubt it leaves a food out.
// This is for preferences: UCLA's data is not reliable enough for allergies.

const GROUPS = {
  fish: ['fish', 'salmon', 'tuna', 'cod', 'tilapia', 'halibut', 'trout', 'anchovy', 'mahi'],
  shellfish: ['shellfish', 'crustacean', 'shrimp', 'crab', 'lobster', 'clam', 'mussel', 'scallop', 'oyster', 'gamberetti'],
  pork: ['pork', 'bacon', 'ham', 'sausage', 'chorizo', 'choripan', 'pepperoni', 'prosciutto', 'pancetta', 'salami', 'carnitas', 'rasher'],
  beef: ['beef', 'burger', 'steak', 'pastrami', 'brisket', 'carne asada', 'meatball', 'bison'],
  poultry: ['chicken', 'turkey', 'pollo', 'tacchino', 'duck'],
  dairy: ['dairy', 'milk', 'cheese', 'cream', 'yogurt', 'butter', 'mozzarella', 'parmesan', 'feta', 'queso'],
  egg: ['egg', 'omelet', 'frittata'],
  nut: ['nut', 'peanut', 'almond', 'walnut', 'pecan', 'cashew', 'pistachio', 'hazelnut'],
  gluten: ['gluten', 'wheat'],
  wheat: ['wheat', 'gluten'],
};
GROUPS.seafood = [...GROUPS.fish, ...GROUPS.shellfish];
GROUPS.meat = [...GROUPS.pork, ...GROUPS.beef, ...GROUPS.poultry, 'lamb', 'meat'];

export const GROUP_NAMES = Object.keys(GROUPS);

// Dishes whose name doesn't say what's in them. Panda doesn't give us ingredient lists.
const HIDDEN = [[/\bkung pao\b/, 'peanut']];

export const singular = (w) => (/ies$/.test(w) ? w.replace(/ies$/, 'y') : /(oe|che|she)s$/.test(w) ? w.slice(0, -2)
  : /[^s]s$/.test(w) ? w.slice(0, -1) : w);
const plural = (w) => (w.endsWith('y') ? `${w.slice(0, -1)}(?:y|ies)` : `${w}(?:e?s)?`);
const plain = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export function parseDislikes(input) {
  return [...new Set(plain(String(input ?? '')).split(/[,;\n]+/)
    .map((s) => s.replace(/^\s*(no|and)\s+/, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean))];
}

/** Drops manufacturer fine print in round brackets, so "beef" doesn't match "beef flavoring". */
function withoutFinePrint(s) {
  for (let prev; prev !== s;) { prev = s; s = s.replace(/\([^()]*\)/g, ' '); }
  return s;
}

export function makeDislikeCheck(terms) {
  const tests = terms.map((term) => {
    const words = GROUPS[singular(term)] ?? GROUPS[term] ?? [singular(term)];
    return { term, regex: new RegExp(`\\b(?:${words.map(plural).join('|')})\\b`) };
  });
  return (food) => {
    const text = plain([
      food.name, ...HIDDEN.filter(([dish]) => dish.test(plain(food.name))).map(([, has]) => has), withoutFinePrint(food.ingredients.join(' ; ')), ...food.tagged_allergens,
      ...(food.allergens ?? []), ...food.missingAllergens.map((m) => m.allergen),
    ].join(' ; ').replaceAll('-', ' '));
    return tests.find((t) => t.regex.test(text))?.term ?? null;
  };
}
