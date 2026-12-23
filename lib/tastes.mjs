// What a craving means in terms of real foods. Normal code, no AI: it works from a
// food's name, type and numbers. Claude adds its own picks on top of this.
import { ounces } from './issues.mjs';

const has = (regex) => (f) => regex.test(f.name);
const kind = (...categories) => (f) => categories.includes(f.category);
const perOunce = (f) => f.calories / (ounces(f.serving_size) ?? 6);
const isMain = kind('main', 'salad', 'breakfast', 'soup');

export const TAGS = {
  // By name only: a pinch of chile in the ingredients doesn't make a dish spicy.
  spicy: { label: 'Spicy', test: (f) => /\b(spicy|jalape[nñ]o|habanero|serrano|sriracha|buffalo|cajun|kung pao|nashville|hot chicken|tabasco|chipotle|harissa|gochujang|diabla|fresno|hot & sour|chil[ei]|chili|deviled)\b/i.test(f.name) && !/cheese sauce|cream cheese/i.test(f.name) },
  light: { label: 'Light', test: (f) => (isMain(f) ? f.calories <= 420 && perOunce(f) <= 48 : f.calories <= 120) },
  filling: { label: 'Filling', test: (f) => isMain(f) && f.calories >= 500 && f.protein_g >= 20 },
  comfort: { label: 'Comfort food', test: has(/\b(mac|cheese|pizza|burger|fries|fried|mashed|gravy|grilled cheese|meatloaf|pot pie|lasagna|chili|chowder|pancakes?|waffles?|fondue|ramen|bbq|croque|wings|tenders)\b/i) },
  fresh: { label: 'Fresh', test: (f) => ['salad', 'fruit'].includes(f.category) || /\b(fresh|caprese|poke|garden|cucumber|greens|citrus|mango|berry|berries)\b/i.test(f.name) },
  warm: { label: 'Warm and cozy', test: (f) => f.category === 'soup' || /\b(stew|chili|ramen|curry|oatmeal|hot chocolate|pot pie|chai|latte|noodle soup)\b/i.test(f.name) },
  crispy: { label: 'Crispy', test: has(/\b(crispy|crunch(y|er)?|fried|fries|tenders|chips|wings|egg rolls?|spring rolls?|hash browns?|hush pupp(y|ies)|rangoon)\b/i) },
  cheesy: { label: 'Cheesy', test: has(/\b(chees[ey]|mozzarella|provolone|fondue|queso|swiss|cheddar|pizza|formaggi|margherita|caprese|croque|quesadilla)\b/i) },
  sweet: { label: 'Something sweet', test: (f) => f.category === 'dessert' || /\b(waffle|pancakes?|french toast|crepe|parfait|muffin|danish|turnover|mocha|horchata|caramel|chocolate)\b/i.test(f.name) },
  coffee: { label: 'Coffee', test: has(/\b(coffee|latte|espresso|americano|cappuccino|mocha|cold brew)\b/i) },
  veggies: { label: 'Vegetables', test: has(/\b(vegetables?|veggie|broccoli|carrots?|brussels|cauliflower|spinach|kale|greens|salad|asparagus|zucchini|squash|beets|green beans?|mushrooms?|string bean|eggplant)\b/i) },
  fruit: { label: 'Fruit', test: (f) => f.category === 'fruit' || /\b(fruit|berry|berries|parfait)\b/i.test(f.name) },
  pizza: { label: 'Pizza', test: has(/\b(pizza|margherita|campania|carnivora|formaggi|genova|flatbread)\b/i) },
  burger: { label: 'Burger', test: has(/\bburgers?\b|cheeseburger/i) },
  sandwich: { label: 'Sandwich', test: has(/\b(sandwich|wrap|panini|torta|po boy|hoagie|blt|croque|tacchino|pollo parma|florentino|genova)\b/i) },
  salad: { label: 'Salad', test: kind('salad') },
  soup: { label: 'Soup', test: kind('soup') },
  noodles: { label: 'Pasta or noodles', test: has(/\b(pasta|penne|spaghetti|noodles?|chow mein|chow fun|ramen|lasagna|udon|fettuccine|gnocchi|mac)\b/i) },
  rice: { label: 'Rice', test: has(/\b(rice|risotto|pilaf|bibimbap|biryani)\b/i) },
  breakfast: { label: 'Breakfast food', test: (f) => f.category === 'breakfast' || /\b(breakfast|brunch|(scrambled|fried|poached|cooked) eggs?)\b/i.test(f.name) },
  chicken: { label: 'Chicken', test: (f) => /\b(chicken|pollo)\b/i.test(f.name) && !/vegan|beyond/i.test(f.name) },
  beef: { label: 'Beef', test: (f) => /\b(beef|steak|burger|carne asada|brisket|pastrami)\b/i.test(f.name) && !/beyond|unreal|turkey|tofu/i.test(f.name) },
  seafood: { label: 'Seafood', test: has(/\b(fish|salmon|shrimp|tuna|cod|clam|crab|lobster|trout|gamberetti|salmone|seafood)\b/i) },
  asian: { label: 'Asian', test: (f) => f.id.startsWith('panda-express-') || /\b(teriyaki|kung pao|orange chicken|bibimbap|ramen|pho|banh mi|curry|stir[- ]?fry|chow|korean|thai|asian|sesame|sushi|poke|udon|tikka|masala)\b/i.test(f.name) },
  mexican: { label: 'Mexican', test: has(/\b(tacos?|burrito|quesadilla|nachos|torta|carnitas|carne asada|enchiladas?|pozole|tostada|elote|horchata|queso fresco|picadillo|guacamole|de la olla|baja|mexican)\b/i) },
  italian: { label: 'Italian', test: has(/\b(pizza|pasta|penne|panini|margherita|caprese|pesto|parma|scampi|florentino|genova|campania|formaggi|prosciutto|insalata|tiramisu|lasagna|gnocchi|risotto|italian)\b/i) },
  specific: { label: 'You asked for', test: () => false }, // Only ever matched by Claude's picks.
};
export const TAG_NAMES = Object.keys(TAGS);

// Backed by UCLA's own labels, so a dish without the label is left out.
export const DIETS = {
  vegetarian: { label: 'Vegetarian', badges: ['Vegetarian', 'Vegan'] },
  vegan: { label: 'Vegan', badges: ['Vegan'] },
  halal: { label: 'Halal', badges: ['Halal'] },
};
export const fitsDiet = (food, diet) => food.badges.some((b) => DIETS[diet].badges.includes(b));

/** Sauces, sprinkles and other bits never count as "something cheesy". */
export const matchesTag = (food, tag) => food.calories > 0 && food.category !== 'dressing' && TAGS[tag].test(food);
