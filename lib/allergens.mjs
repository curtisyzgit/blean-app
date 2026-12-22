// Compares UCLA's "Allergens" line with its own ingredient list. This can only
// raise a warning. No warning does NOT mean a food is safe or allergen-free.

const WORDS = {
  Dairy: /\b(milk|dairy)\b/i,
  Eggs: /\beggs?\b/i,
  Wheat: /\bwheat\b/i,
  Soy: /\bsoy(beans?)?\b/i,
  Peanut: /\bpeanuts?\b/i,
  'Tree-Nuts': /\b(tree nuts?|almonds?|pecans?|walnuts?|cashews?|pistachios?|hazelnuts?)\b/i,
  Sesame: /\bsesame\b/i,
  Fish: /\bfish\b/i,
  'Crustacean-Shellfish': /\b(shellfish|shrimp|crab|lobster)\b/i,
};
const KNOWN = new Set([...Object.keys(WORDS), 'Gluten']);

/** Returns [{ allergen, because }] for allergens named in ingredients but not listed. */
export function findMissingAllergens(ingredients, listed) {
  const found = new Map();
  const add = (allergen, because) => {
    if (KNOWN.has(allergen) && !(listed ?? []).includes(allergen) && !found.has(allergen)) {
      found.set(allergen, because);
    }
  };
  for (const tag of ingredients.tagged_allergens) add(tag, 'UCLA tagged one of its ingredients');
  const text = ingredients.ingredients.join(' ; ');
  // Label statements like "CONTAINS: PEANUTS." but not "may contain",
  // "contains no peanuts" or "contains 2% or less of".
  const label = /(?<!may )\bcontains\b:?(?!\s*(?:no\b|less\b|up to\b|one or more\b|\d))(.*?)(?=[.)\];]|may contain|ingredients:|$)/gi;
  for (const [statement, contents] of text.matchAll(label)) {
    for (const [allergen, word] of Object.entries(WORDS)) {
      if (word.test(contents)) add(allergen, `ingredients say "${statement.trim()}"`);
    }
  }
  if (/\bpeanut butter\b/i.test(text)) add('Peanut', 'ingredients include peanut butter');
  return [...found].map(([allergen, because]) => ({ allergen, because }));
}
