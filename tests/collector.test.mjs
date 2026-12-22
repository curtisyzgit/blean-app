import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { findMissingAllergens } from '../lib/allergens.mjs';
import { findIssues } from '../lib/issues.mjs';
import { parseAmount, parseDishPage, parseHoursPage, parseIngredients, parseMenuPage } from '../scripts/parse-pages.mjs';
import { saveOriginal } from '../scripts/store.mjs';

const page = (f) => readFile(join(import.meta.dirname, 'fixtures', f), 'utf8');

test('reads dish 519 exactly as published', async () => {
  const d = parseDishPage(await page('dish-519.html'));
  assert.equal(d.name, 'Croffle Chicken Sandwich');
  assert.deepEqual(d.published, {
    serving_size: '13.44oz', calories: 1036, protein_g: 32.72, carbs_g: 73.74, fat_g: 71.11,
    allergens: ['Dairy', 'Gluten', 'Eggs', 'Wheat', 'Fish', 'Soy'],
  });
  assert.equal(d.as_printed.Sodium, '2281.44mg');
  assert.equal(d.badges.length, 6);
});

test('a missing value stays missing, never 0', async () => {
  const html = (await page('dish-519.html')).replace('<span>Protein</span>32.72g', '<span>Protein</span>');
  assert.equal(parseDishPage(html).published.protein_g, null);
  assert.equal(parseAmount('<1g', 'g'), null);
  assert.equal(parseAmount('5mg', 'g'), null);
  assert.equal(parseAmount('0g', 'g'), 0);
  assert.equal(parseAmount('1,036', ''), 1036);
});

test('build-your-own placeholder zeros are not saved as nutrition', async () => {
  const d = parseDishPage(await page('dish-3742.html'));
  assert.equal(d.kind, 'build-your-own');
  assert.equal(d.published, null);
  assert.equal(d.options.length, 34);
  assert.ok(d.options.every((o) => o.item && o.source_url));
});

test('reads meals, stations and dishes, including ingredient links', async () => {
  const deNeve = parseMenuPage(await page('menu-de-neve.html'), '2026-12-22');
  assert.equal(deNeve.items.length, 40);
  assert.deepEqual(deNeve.items[1], {
    meal: 'LUNCH', station: 'The Front Burner', name: 'Honey Roasted Chicken',
    item: 'recipe-6359', source_url: 'https://dining.ucla.edu/menu-item/?recipe=6359',
  });
  const study = parseMenuPage(await page('menu-study.html'), '2026-12-22');
  assert.equal(study.items.length, 107);
  assert.equal(study.items.find((i) => i.name === 'Standard Beverage').item, 'ingredient-7919');
});

test('rejects a page showing a different date', async () => {
  const html = await page('menu-de-neve.html');
  assert.throws(() => parseMenuPage(html, '2027-01-04'), /Wrong date/);
  assert.throws(() => parseMenuPage(html, '2026-12-02'), /Wrong date/);
});

test('reads opening hours for the right day', async () => {
  const html = await page('hours.html');
  assert.equal(parseHoursPage(html, '2026-12-22')['cafe-1919'].Lunch, '11:00 a.m. - 2:00 p.m.');
  assert.equal(parseHoursPage(html, '2026-12-25')['cafe-1919'].Lunch, 'Closed');
  assert.equal(parseHoursPage(html, '2027-01-04'), null);
});

test('an original is never overwritten', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'originals-'));
  const same = (r) => r.calories;
  const first = await saveOriginal(dir, '2026-12-22', { calories: 100 }, same);
  assert.equal(await saveOriginal(dir, '2026-12-23', { calories: 100 }, same), null);
  await saveOriginal(dir, '2026-12-22', { calories: 200 }, same);
  assert.equal(JSON.parse(await readFile(first, 'utf8')).calories, 100);
  assert.equal((await readdir(dir)).length, 2);
});

test('flags suspicious numbers', () => {
  const p = { serving_size: '1oz', calories: 100, protein_g: 20, carbs_g: 20, fat_g: 10, allergens: null };
  assert.equal(findIssues({ published: p }).length, 1);
  assert.equal(findIssues({ published: { ...p, calories: 250 } }).length, 0);
});

test('reads ingredients as printed', async () => {
  const i = parseIngredients(await page('dish-519.html'));
  assert.equal(i.ingredients.length, 6);
  assert.match(i.ingredients[0], /^Chicken Breaded Tenderloin Fritter/);
  assert.equal(i.ingredients.at(-1), 'Sliced Dill Chip Pickle');
  assert.deepEqual(i.tagged_allergens, ['Dairy', 'Eggs', 'Gluten', 'Soy', 'Wheat']);
  assert.equal(parseIngredients(await page('dish-3742.html')), null);
});

test('warns when ingredients name an allergen the list leaves out', async () => {
  const check = (text, listed, tags = []) =>
    findMissingAllergens({ ingredients: [text], tagged_allergens: tags }, listed).map((m) => m.allergen);
  const box = parseIngredients(await page('dish-799.html'));
  assert.deepEqual(findMissingAllergens(box, ['None']).map((m) => m.allergen).sort(), ['Peanut', 'Soy']);
  assert.deepEqual(check('Creamy Peanut Butter, Jelly', ['Wheat']), ['Peanut']);
  assert.deepEqual(check('Cheese (Contains: Milk)', ['None']), ['Dairy']);
  assert.deepEqual(check('Cheese (Contains: Milk)', ['Dairy']), []);
  assert.deepEqual(check('Pea protein. CONTAINS NO PEANUTS OR TREE NUTS', ['None']), []);
  assert.deepEqual(check('Chocolate. MAY CONTAIN: PEANUTS', ['None']), []);
  assert.deepEqual(check('CONTAINS SULFITES. CONTAINS: COCONUT.', ['None']), []);
});
