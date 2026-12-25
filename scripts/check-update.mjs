// The daily update runs this before new menus go live. It stops the update if a saved file
// was changed or removed (originals are never edited), or if the site couldn't read a day.
import { execFileSync } from 'node:child_process';
import { loadDay, savedDates } from '../lib/foods.mjs';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const touched = git('diff', '--cached', '--name-only', '--no-renames', '--diff-filter=a');
if (touched) {
  console.error(`These saved files were changed or removed, so nothing was updated:\n${touched}`);
  process.exit(1);
}
const dates = new Set(git('diff', '--cached', '--name-only', 'data/menus').split('\n').map((f) => f.split('/')[2]).filter(Boolean));
for (const date of (await savedDates()).filter((d) => dates.has(d))) {
  const day = await loadDay(date);
  const ucla = day.places.filter((p) => !p.restaurant);
  const foods = ucla.reduce((n, p) => n + p.entries.length, 0);
  if (!foods) throw new Error(`${date} has menus, but no food could be read from them`);
  console.log(`${date}: ${ucla.length} places, ${foods} foods`);
}
