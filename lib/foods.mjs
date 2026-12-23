// Reads and saves food data. Published originals are only ever read here.
// Changes go to data/corrections.json and new foods to data/custom-foods.json.
import { randomUUID } from 'node:crypto';
import { readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { findMissingAllergens } from './allergens.mjs';
import { CATEGORIES, classify } from './classify.mjs';
import { withEstimate } from './estimates.mjs';
import { findIssues } from './issues.mjs';
import { PLACES } from './places.mjs';

export const dataFolder = () => process.env.BLEAN_DATA ?? join(/* turbopackIgnore: true */ process.cwd(), 'data');
export const MEALS = ['breakfast', 'lunch', 'dinner'];
export const NUMBERS = { calories: 5000, protein_g: 400, carbs_g: 700, fat_g: 500 }; // field: highest allowed
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });

const readJson = async (path) => JSON.parse(await readFile(path, 'utf8'));
const orIfMissing = (fallback) => (err) => {
  if (err.code === 'ENOENT') return fallback;
  throw err;
};
const list = async (folder) => (await readdir(folder).catch(orIfMissing([]))).filter((f) => !f.startsWith('.'));

async function newest(folder) {
  const files = (await list(folder)).filter((f) => f.endsWith('.json'))
    .sort((a, b) => a.replace('.json', '').localeCompare(b.replace('.json', ''), 'en', { numeric: true }));
  return files.length ? { file: files.at(-1), data: await readJson(join(folder, files.at(-1))) } : null;
}

const readList = (name) => readJson(join(dataFolder(), name)).catch(orIfMissing([]));

// UCLA's pages print these too, but we first saved them only as text, like "9.04g".
const PRINTED = { fiber_g: 'Dietary Fiber', saturated_fat_g: 'Saturated Fat', added_sugar_g: 'Includes Added Sugars' };
function moreNutrients(original) {
  return Object.fromEntries(Object.entries(PRINTED).map(([field, label]) => {
    const printed = /^(\d+(?:\.\d+)?|\.\d+)g$/.exec(original.as_printed?.[label] ?? '');
    return [field, original.published?.[field] ?? (printed ? Number(printed[1]) : null)];
  }));
}

/** Combines an original with your changes. The original stays available as `published`. */
export function applyChanges({ original, originalFile, ingredients, station, changes }) {
  const published = original.published ?? null;
  const values = { name: original.name, ...(published ?? {}), ...moreNutrients(original) };
  let category = original.category ?? null;
  let hidden = false;
  const corrected = {};
  for (const c of changes) {
    if (c.reset) delete corrected[c.field];
    else corrected[c.field] = { value: c.corrected_value, reason: c.reason, on: c.corrected_on, original_file: c.original_file };
  }
  for (const [field, { value }] of Object.entries(corrected)) {
    if (field === 'category') category = value;
    else if (field === 'hidden') hidden = value;
    else values[field] = value;
  }
  const isDish = original.kind !== 'build-your-own';
  const numbersFixed = Object.keys(corrected).some((f) => f in NUMBERS);
  const text = ingredients ?? { ingredients: [], tagged_allergens: [] };
  return {
    id: original.item,
    kind: original.kind ?? 'dish',
    source_url: original.source_url ?? null,
    badges: original.badges ?? [],
    custom: original.kind === 'custom',
    published: published && { name: original.name, ...published },
    ...values,
    category: category ?? classify(values.name, station, values),
    hidden,
    corrected,
    // If you fixed the numbers yourself, trust them over the automatic check.
    issues: isDish ? findIssues({ published: { calories: null, protein_g: null, carbs_g: null, fat_g: null, serving_size: null, ...values } })
      .filter((i) => !(numbersFixed && i.startsWith('says '))) : [],
    missingAllergens: isDish ? findMissingAllergens(text, values.allergens) : [],
    ingredients: text.ingredients,
    tagged_allergens: text.tagged_allergens,
    changedSinceCorrection: !original.kind?.startsWith('custom')
      && Object.values(corrected).some((c) => c.original_file && c.original_file !== originalFile),
  };
}

/** Chain restaurants whose menu is the same every day, from data/restaurants. */
export async function loadRestaurants() {
  const files = (await list(join(dataFolder(), 'restaurants'))).filter((f) => f.endsWith('.json')).sort();
  return Promise.all(files.map(async (f) => ({ slug: f.replace('.json', ''), ...(await readJson(join(dataFolder(), 'restaurants', f))) })));
}

/** Everywhere a food can be served, for the editor. */
export const allPlaces = async () => [...Object.values(PLACES), ...(await loadRestaurants())].map(({ name, area }) => ({ name, area }));

async function loadFood(id, station, allChanges, category) {
  const dir = dataFolder();
  const original = await newest(join(dir, 'originals', id));
  if (!original) return null;
  if (category) original.data = { ...original.data, category };
  const ingredients = await newest(join(dir, 'ingredients', id));
  return applyChanges({
    original: original.data,
    originalFile: `originals/${id}/${original.file}`,
    ingredients: ingredients?.data,
    station,
    changes: allChanges.filter((c) => c.item === id),
  });
}

function customFood(c, allChanges) {
  const { item, name, category, source_url, serving_size, calories, protein_g, carbs_g, fat_g, allergens } = c;
  const food = applyChanges({
    original: { item, name, category, source_url, kind: 'custom', published: { serving_size, calories, protein_g, carbs_g, fat_g, allergens } },
    originalFile: 'custom-foods.json',
    changes: allChanges.filter((x) => x.item === item),
  });
  return { ...food, place: c.place, meals: c.meals };
}

export const savedDates = async () => (await list(join(dataFolder(), 'menus'))).sort();

/**
 * Every place and food for one date, including foods you added yourself, with
 * Bruin Lean's estimates applied. photoRatios: { food id: [one ratio per person] }.
 */
export async function loadDay(date, photoRatios = {}) {
  const dir = join(dataFolder(), 'menus', date);
  const [changes, customs] = await Promise.all([readList('corrections.json'), readList('custom-foods.json')]);
  const places = await Promise.all((await list(dir)).map(async (slug) => {
    const { data: menu } = await newest(join(dir, slug));
    const entries = await Promise.all(menu.items.filter((i) => i.item).map(async (i) => ({
      food: await loadFood(i.item, i.station, changes), period: i.meal, station: i.station,
    })));
    return {
      slug, name: menu.location, area: PLACES[slug]?.area ?? 'hill', allYouCanEat: PLACES[slug]?.allYouCanEat ?? false,
      hours: menu.hours, entries: entries.filter((e) => e.food),
    };
  }));
  for (const r of await loadRestaurants()) {
    const closed = r.closed?.some((c) => date >= c.from && date <= c.to);
    const entries = await Promise.all(r.items.filter((i) => !i.regional && i.planned !== false).map(async (i) => ({
      food: await loadFood(i.item, i.station, changes, i.category), meals: r.meals, station: i.station, base: i.base ?? false,
    })));
    places.push({
      slug: r.slug, name: r.name, area: r.area, allYouCanEat: false, restaurant: true,
      acceptsMealSwipes: r.acceptsMealSwipes, note: r.note ?? null,
      hours: closed ? { Breakfast: 'Closed', Lunch: 'Closed', Dinner: 'Closed' } : null,
      entries: entries.filter((e) => e.food),
    });
  }
  for (const c of customs) {
    let place = places.find((p) => p.name === c.place.name);
    if (!place) {
      const known = Object.entries(PLACES).find(([, p]) => p.name === c.place.name);
      place = { slug: known?.[0] ?? `custom-${c.place.name}`, name: c.place.name, area: c.place.area, allYouCanEat: false, hours: null, entries: [] };
      places.push(place);
    }
    place.entries.push({ food: customFood(c, changes), meals: c.meals, station: 'Added by you' });
  }
  for (const p of places) p.entries = p.entries.map((e) => ({ ...e, food: withEstimate(e.food, photoRatios[e.food.id]) }));
  return { date, places };
}

/**
 * Every food ever collected or added, for the Foods page. The numbers here are the
 * published ones (plus corrections by hand); Bruin Lean's estimate is in `estimate`.
 */
export async function loadAllFoods(photoRatios = {}) {
  const [changes, customs, ids, dates, restaurants] = await Promise.all([
    readList('corrections.json'), readList('custom-foods.json'), list(join(dataFolder(), 'originals')), savedDates(), loadRestaurants(),
  ]);
  const seen = new Map(); // food id -> { station, places, category }
  for (const r of restaurants) {
    for (const i of r.items) seen.set(i.item, { station: i.station, category: i.category, places: new Set([i.regional ? `${r.name} (some locations only)` : r.name]) });
  }
  for (const date of dates) {
    for (const slug of await list(join(dataFolder(), 'menus', date))) {
      const { data: menu } = await newest(join(dataFolder(), 'menus', date, slug));
      for (const i of menu.items) {
        if (!seen.has(i.item)) seen.set(i.item, { station: i.station, places: new Set() });
        seen.get(i.item).places.add(menu.location);
      }
    }
  }
  const foods = await Promise.all(ids.map(async (id) => ({
    ...(await loadFood(id, seen.get(id)?.station, changes, seen.get(id)?.category)),
    places: [...(seen.get(id)?.places ?? ['Build-your-own ingredient'])],
  })));
  foods.push(...customs.map((c) => ({ ...customFood(c, changes), places: [c.place.name] })));
  return foods.map((f) => ({ ...f, estimate: withEstimate(f, photoRatios[f.id]).estimate })).sort((a, b) => a.name.localeCompare(b.name));
}

/** What has been saved for each date, so gaps are easy to spot. */
export async function menuCoverage() {
  return Promise.all((await savedDates()).map(async (date) => {
    const { places } = await loadDay(date);
    return { date, places: places.filter((p) => !p.restaurant && (p.hours !== null || PLACES[p.slug])).map((p) => ({ name: p.name, count: p.entries.filter((e) => !e.food.custom).length })).filter((p) => p.count) };
  }));
}

// ---- Saving ----

let queue = Promise.resolve();
/** Adds entries to a list file. Changes run one at a time so none are lost. */
function append(name, makeEntries) {
  const job = queue.then(async () => {
    const path = join(dataFolder(), name);
    const entries = await makeEntries();
    if (!entries.length) return entries;
    const temp = `${path}.${randomUUID()}.tmp`;
    await writeFile(temp, JSON.stringify([...(await readList(name)), ...entries], null, 2) + '\n');
    await rename(temp, path); // Swaps in the finished file, so it's never half-written.
    return entries;
  });
  queue = job.catch(() => {});
  return job;
}

export class InputError extends Error {}
const text = (v, label, max, required) => {
  const s = String(v ?? '').trim();
  if (required && !s) throw new InputError(`Please fill in ${label}.`);
  if (s.length > max) throw new InputError(`${label} is too long.`);
  return s || null;
};
function cleanValue(field, v) {
  if (field in NUMBERS) {
    if (v === null || String(v).trim() === '') throw new InputError(`Please enter a number for ${field.replace('_g', '')}.`);
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0 || n > NUMBERS[field]) throw new InputError(`${field.replace('_g', '')} must be between 0 and ${NUMBERS[field]}.`);
    return n;
  }
  if (field === 'name') return text(v, 'the name', 120, true);
  if (field === 'serving_size') return text(v, 'the serving size', 60, true);
  if (field === 'allergens') {
    const names = [...new Set(String(v ?? '').split(',').map((s) => s.trim()).filter(Boolean))];
    return names.length ? names : null;
  }
  if (field === 'category') {
    if (!Object.hasOwn(CATEGORIES, v)) throw new InputError('Please choose a category.');
    return v;
  }
  if (field === 'hidden') return v === true;
  throw new InputError(`"${field}" can't be changed.`);
}

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const isFoodId = (id) => /^(recipe|ingredient)-\d+$/.test(id) || /^custom-[0-9a-f-]{36}$/.test(id)
  || /^(panda-express|taco-bell)-[a-z0-9-]{1,80}$/.test(id);

async function findFood(id) {
  if (!isFoodId(id)) return null;
  const changes = await readList('corrections.json');
  if (!id.startsWith('custom-')) {
    const listed = (await loadRestaurants()).flatMap((r) => r.items).find((i) => i.item === id);
    return loadFood(id, listed?.station ?? null, changes, listed?.category);
  }
  const c = (await readList('custom-foods.json')).find((x) => x.item === id);
  return c ? customFood(c, changes) : null;
}

/** Records changes to a food. Only fields that really changed are saved. */
export function saveChanges(id, edits, reason) {
  return append('corrections.json', async () => {
    const food = await findFood(id);
    if (!food) throw new InputError("That food doesn't exist.");
    const why = text(reason, 'the reason', 300, false);
    const original = id.startsWith('custom-') ? 'custom-foods.json' : `originals/${id}/${(await newest(join(dataFolder(), 'originals', id))).file}`;
    const entries = [];
    for (const [field, raw] of Object.entries(edits)) {
      const value = cleanValue(field, raw);
      if (same(value, food[field])) continue;
      const entry = { item: id, original_file: original, field };
      // Typing the original value back in simply removes the correction.
      if (food.published && field in food.published && same(value, food.published[field])) entry.reset = true;
      else entry.corrected_value = value;
      entries.push({ ...entry, reason: why, corrected_on: today() });
    }
    return entries;
  });
}

/** Goes back to the original numbers. The history of changes is kept. */
export function resetFood(id) {
  return append('corrections.json', async () => {
    const food = await findFood(id);
    if (!food) throw new InputError("That food doesn't exist.");
    return Object.keys(food.corrected).map((field) => ({ item: id, field, reset: true, reason: null, corrected_on: today() }));
  });
}

export function addFood(input) {
  return append('custom-foods.json', async () => {
    const placeName = text(input.place, 'where it is served', 80, true);
    const known = (await allPlaces()).find((p) => p.name === placeName);
    const area = known?.area ?? input.area;
    if (!['hill', 'ackerman'].includes(area)) throw new InputError('Please choose the Hill or Ackerman.');
    const meals = MEALS.filter((m) => input.meals?.includes(m));
    if (!meals.length) throw new InputError('Please choose at least one meal.');
    const source = text(input.source_url, 'the source link', 500, false);
    if (source && !/^https?:\/\/\S+$/i.test(source)) throw new InputError('The source link should start with https://');
    const food = { item: `custom-${randomUUID()}`, added_on: today(), place: { name: placeName, area }, meals, source_url: source };
    for (const f of ['name', 'category', 'serving_size', 'calories', 'protein_g', 'carbs_g', 'fat_g', 'allergens']) food[f] = cleanValue(f, input[f]);
    return [food];
  });
}
