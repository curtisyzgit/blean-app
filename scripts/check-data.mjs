// Looks for missing or suspicious published numbers. It only reports; it never changes data.
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { findMissingAllergens } from '../lib/allergens.mjs';
import { findIssues } from '../lib/issues.mjs';

const DATA = join(import.meta.dirname, '..', 'data');
const readJson = async (p) => JSON.parse(await readFile(p, 'utf8'));

const newest = async (folder) => {
  const files = (await readdir(folder)).filter((f) => f.endsWith('.json'));
  files.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  return readJson(join(folder, files.at(-1)));
};
const items = new Map();
for (const id of await readdir(join(DATA, 'originals'))) items.set(id, await newest(join(DATA, 'originals', id)));
const all = [...items.values()];
console.log(`${all.length} items (${all.filter((r) => r.kind === 'build-your-own').length} build-your-own)`);
console.log(`Without a source link: ${all.filter((r) => !r.source_url).length}`);
const noAllergens = all.filter((r) => r.published && (!r.published.allergens || r.published.allergens.join() === 'None'));
console.log(`Allergens "None" or missing: ${noAllergens.length} (this does NOT mean allergen-free: UCLA's list is sometimes wrong)`);
for (const date of await readdir(join(DATA, 'menus'))) {
  for (const slug of await readdir(join(DATA, 'menus', date))) {
    const menu = await newest(join(DATA, 'menus', date, slug));
    const missing = menu.items.filter((i) => !items.has(i.item));
    console.log(`${date} ${menu.location}: ${menu.items.length} listed, ${missing.length} without saved data`);
    for (const i of menu.items) {
      const saved = items.get(i.item);
      if (saved && saved.name !== i.name) console.log(`  name differs: menu "${i.name}", page "${saved.name}"`);
    }
  }
}
let withIngredients = 0;
const warnings = [];
for (const r of all) {
  const list = await newest(join(DATA, 'ingredients', r.item)).catch((err) => {
    if (err.code !== 'ENOENT') throw err;
  });
  if (!list) continue;
  withIngredients++;
  const missing = findMissingAllergens(list, r.published?.allergens);
  if (missing.length) warnings.push(`- ${r.name} (${r.item}): ${missing.map((m) => `${m.allergen}, ${m.because}`).join('; ')}`);
}
console.log(`Ingredient lists saved: ${withIngredients}`);
console.log(`\nAllergens that look missing from UCLA's list (${warnings.length} items; there may be more):`);
for (const w of warnings) console.log(w);

console.log('\nWorth a look:');
for (const r of all) for (const issue of findIssues(r)) console.log(`- ${r.name} (${r.item}): ${issue}`);
