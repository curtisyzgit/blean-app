// Sorts a food into a category using its name and station, so the planner can
// build sensible meals. Anyone can override the category in the food editor.
import { ounces } from './issues.mjs';

export const CATEGORIES = {
  main: 'Main dish', salad: 'Salad (as a meal)', breakfast: 'Breakfast food', side: 'Side', soup: 'Soup',
  fruit: 'Fruit', snack: 'Snack', dessert: 'Dessert', drink: 'Drink', dressing: 'Dressing or sauce',
};

const NAME_RULES = [
  ['main', /\bfish (&|and) chips\b/i],
  ['dessert', /\bcookies?$/i],
  ['main', /\b(sandwich|burger|wrap|burrito|taco|quesadilla|panini|pizza|flatbread|bowl)s?\b/i],
  ['dressing', /\b(dressing|vinaigrette|sauce|aioli|mayo|mustard|ketchup|salsa|syrup|gravy|spread|chimichurri)$/i],
  ['drink', /\b(latte|coffee|espresso|americano|cappuccino|tea|juice|lemonade|kombucha|smoothie|hot chocolate|beverage|agua fresca)$|\bmilk$|\bcoffee\b/i],
  ['breakfast', /\b(waffle|pancake|cr[eê]pe|french toast|bagel|croissant|muffin|danish|turnover|scone|muesli|parfait|oats|oatmeal|cereal|granola|yogurt|chia pudding|omelet(te)?|frittata|scrambled?|hash ?browns?|breakfast|croque|benedict)s?\b/i],
  ['soup', /\b(soup|chowder|bisque|stew|chili|pozole|ramen)$/i],
  ['dessert', /\b(cookie|brownie|cake|cheesecake|tart|pie|ice cream|gelato|sorbet|tiramisu|eclair|crisp|cobbler|flan|chocoflan|pudding|cupcake|blondie|churro|macaron|frozen yogurt)s?\b/i],
  ['fruit', /^(fresh |sliced |diced )*(\w+ ){0,2}(apple|banana|orange|watermelon|pineapple|cantaloupe|honeydew|grape|strawberr(y|ie)|berr(y|ie)|pear|mango|kiwi|fruit( cup| salad)?)s?$/i],
  ['snack', /\b(chips|popcorn|pretzels|trail mix|crackers|crudite box)\b/i],
  ['salad', /\bsalad\b/i],
  ['side', /\b(fries|rice|beans|lentils|potato(es)?|quinoa|farro|couscous|vegetables?|broccoli|carrots?|corn|cauliflower|sprouts|asparagus|zucchini|squash|spinach|kale|peppers|pur[eé]e|bread|roll|slaw|chippers)\b/i],
];
const STATION_RULES = [
  ['drink', /beverage|coffee|espresso|kombucha/i],
  ['dressing', /dressing/i],
  ['dessert', /sweet|dolci|dessert/i],
  ['breakfast', /cr[eê]pes|waffles|bagel|breakfast|pastries/i],
  ['salad', /insalate|market salads$/i],
  ['main', /panini|pizz|sandwich|grill|plates|fries/i],
  ['soup', /soup/i],
];

export function classify(name, station, values) {
  const byStation = STATION_RULES.find(([, r]) => r.test(station ?? ''))?.[0];
  if (byStation === 'drink' || byStation === 'dressing') return byStation;
  const byName = NAME_RULES.find(([, r]) => r.test(name))?.[0];
  // "Beef Chili Fondue Fries" is a meal, a small scoop of fries is a side.
  if (byName === 'side' && (values.calories ?? 0) >= 450) return 'main';
  // Chicken with rice or potatoes in its name still counts as a main dish.
  if (byName === 'side' && (values.protein_g ?? 0) >= 15) return 'main';
  if (byName) return byName;
  if (byStation) return byStation;
  const oz = ounces(values.serving_size);
  const hearty = (values.protein_g ?? 0) >= 7 && (values.calories ?? 0) >= 100;
  return hearty && (oz === null || oz >= 2) ? 'main' : 'side';
}
