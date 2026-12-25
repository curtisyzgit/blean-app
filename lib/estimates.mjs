// Bruin Lean's own estimates, kept apart from the published numbers.
//
// 1. Cooked meat: UCLA's meat numbers are for raw weight. Its ingredient lists say "Raw ...
//    Chicken Breast", and Grilled Rosemary Chicken Breast lists 26 g protein for 4 oz, which
//    matches raw chicken (about 25 g), not cooked (about 35 g). (Checked December 24, 2026.)
//    - Meat served by the piece (a breast, a thigh, a fillet) was cut raw and cooked whole,
//      so the label is right for that piece. No change.
//    - Meat cut up and scooped after cooking (diced, shredded, sliced, shrimp) is served by
//      cooked weight, which holds more than the label says. Those count 25% higher.
//    Not proven: UCLA hasn't said how each station portions. When unsure, no change.
// 2. Food photos: if several people's photos agree that a dish is off, its number
//    slowly moves toward what they show.
//
// Nothing here changes a saved number. The published one always stays in `listed`.

export const MEAT_BOOST = 1.25; // Set to 1 to turn the meat rule off.
const SCALED = ['calories', 'protein_g', 'carbs_g', 'fat_g', 'fiber_g', 'saturated_fat_g', 'added_sugar_g'];

const MEAT = /\b(chicken|turkey|beef|steak|pork|lamb|brisket|tri[- ]?tip|sirloin|ribs?|short ribs?|carnitas|carne asada|salmon|trout|cod|tilapia|halibut|mahi|tuna|fish|shrimp|prawns?|scallops?|wings|duck|bison|tenderloin)\b/i;
// Dishes where meat is only one part, so a 25% increase would be too much.
const MIXED = /\b(sandwich|burger|wrap|tacos?|burrito|quesadilla|pizza|salad|soup|stew|chili|chowder|pasta|penne|noodles?|ramen|bowl|fries|frites|nachos|torta|croissant|scramble|omelet|platter|plate|box|po boy|pie|casserole|lasagna|enchiladas?|egg rolls?|potstickers?|dumplings?|fried rice|chips|tenders|nuggets|sauce|gravy|flavou?r(ed|ing)?)s?\b/i;
// Already cooked or cured when it's weighed, so the theory doesn't apply.
const READY_MADE = /\b(bacon|rasher|ham|sausage|pepperoni|salami|prosciutto|pancetta|pastrami|hot dog|chorizo|jerky|meatballs?|deli|canned)\b/i;
// Cut up or small, so it's scooped by cooked weight instead of served as one raw-cut piece.
const SCOOPED = /\b(diced|chopped|cubed|shredded|pulled|sliced|ground|minced|carne asada|carnitas|bulgogi|stir[- ]?fr(y|ied)|shrimp|prawns?|scallops?)\b/i;
const PLANTS = /\b(beyond|impossible|unreal|vegan|vegetarian|meatless|plant|tofu|tempeh|seitan|jackfruit)\b/i;

/** Plain cooked meat, poultry or fish from UCLA Dining. When unsure, it says no. */
export function isPlainMeat(food) {
  if (!/^(recipe|ingredient)-/.test(food.id) || !['main', 'side'].includes(food.category)) return false;
  if (food.badges.some((b) => /^(vegan|vegetarian)$/i.test(b))) return false;
  if (!MEAT.test(food.name) || MIXED.test(food.name) || READY_MADE.test(food.name) || PLANTS.test(food.name)) return false;
  // Breading, rice or a sweet sauce would show up as carbs.
  return food.calories > 0 && (food.carbs_g ?? 0) * 4 <= food.calories * 0.25;
}

/** Plain meat that's scooped by cooked weight, so its label (for raw weight) is too low. */
export function isScoopedMeat(food) {
  return isPlainMeat(food) && SCOOPED.test(food.name);
}

const median = (list) => {
  const s = [...list].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export const PEOPLE_NEEDED = 5;
/**
 * ratios: one number per person, their photo estimate divided by the published number.
 * base: what Bruin Lean uses before photos (1.25 for scooped meats, otherwise 1).
 * Returns the new multiplier, or null when the photos don't clearly show anything.
 */
export function factorFromPhotos(ratios, base = 1) {
  const believable = ratios.filter((r) => r >= 0.4 && r <= 2.5);
  if (believable.length < PEOPLE_NEEDED) return null;
  const middle = median(believable);
  if (median(believable.map((r) => Math.abs(r - middle))) > 0.25) return null; // They disagree too much.
  if (Math.abs(middle - base) < base * 0.1) return null; // Close enough already.
  const sameSide = believable.filter((r) => Math.sign(r - base) === Math.sign(middle - base)).length;
  if (sameSide / believable.length < 0.7) return null;
  const trust = believable.length / (believable.length + 5); // 5 people move it halfway, 20 people 80%.
  return Math.min(1.6, Math.max(0.6, base + (middle - base) * trust));
}

const round = (n) => Math.round(n * 100) / 100;

/** Adds Bruin Lean's estimate to a food. ratios come from everyone's photos of it, if any. */
export function withEstimate(food, ratios = []) {
  const byHand = SCALED.some((f) => f in food.corrected); // A correction made by hand wins.
  if (food.kind !== 'dish' || !food.calories || byHand) return { ...food, estimate: null };
  const base = isScoopedMeat(food) ? MEAT_BOOST : 1;
  const fromPhotos = factorFromPhotos(ratios, base);
  const factor = fromPhotos ?? base;
  if (factor === 1) return { ...food, estimate: null };
  const next = { ...food, estimate: {
    factor: round(factor), why: fromPhotos === null ? 'meat' : 'photos', people: fromPhotos === null ? 0 : ratios.length,
    listed: { calories: food.calories, protein_g: food.protein_g },
  } };
  for (const f of SCALED) if (typeof food[f] === 'number') next[f] = round(food[f] * factor);
  return next;
}

const TRUST_IN_PHOTO = { high: 0.5, medium: 0.35, low: 0.2 };
/**
 * One person's own count for something they photographed: part Bruin Lean's number,
 * part the photo. Never moves more than 40% away from Bruin Lean's number.
 */
export function blendWithPhoto(ours, photo, confidence) {
  if (!(ours > 0)) return Math.round(photo);
  const share = TRUST_IN_PHOTO[confidence] ?? 0.2;
  const mixed = ours * (1 - share) + photo * share;
  return Math.round(Math.min(ours * 1.4, Math.max(ours * 0.6, mixed)));
}
