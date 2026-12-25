// Collects UCLA Dining menus slowly and politely.
//   npm run collect                      today's menus, all locations
//   npm run collect -- --all-days        every date the site has (yesterday to 5 days ahead)
//   npm run collect -- --date 2027-01-04 another day (yesterday to 5 days ahead)
//   npm run collect -- --only bruin-plate,epicuria-at-covel
// Safe to stop and run again: menus already downloaded today are reused, and a
// dish is only downloaded again once its saved page is two weeks old.
import { mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { gunzipSync, gzipSync } from 'node:zlib';
import { PLACES } from '../lib/places.mjs';
import { SITE, parseDishPage, parseHoursPage, parseIngredients, parseMenuPage } from './parse-pages.mjs';
import { saveOriginal } from './store.mjs';

const SECONDS_BETWEEN_REQUESTS = 5;
const DAYS_BEFORE_DISH_IS_REREAD = 14;
const LOCATIONS = Object.fromEntries(Object.entries(PLACES).map(([slug, p]) => [slug, p.name]));

const DATA = join(import.meta.dirname, '..', 'data');
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
const { values: args } = parseArgs({ options: {
  date: { type: 'string' }, only: { type: 'string' }, 'all-days': { type: 'boolean' },
} });
const addDays = (iso, n) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const menuDates = args['all-days'] ? [-1, 0, 1, 2, 3, 4, 5].map((n) => addDays(today, n)) : [args.date ?? today];
if (!/^\d{4}-\d{2}-\d{2}$/.test(menuDates[0])) throw new Error('Write the date like 2027-01-04');
const slugs = args.only ? args.only.split(',') : Object.keys(LOCATIONS);
for (const s of slugs) if (!LOCATIONS[s]) throw new Error(`Unknown location "${s}". Choose from: ${Object.keys(LOCATIONS).join(', ')}`);

class StopEverything extends Error {}
const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));
let lastRequest = 0;
let failuresInARow = 0;
let requests = 0;

async function download(url) {
  for (let attempt = 1; ; attempt++) {
    await sleep(Math.max(0, SECONDS_BETWEEN_REQUESTS - (Date.now() - lastRequest) / 1000));
    let problem;
    try {
      requests++;
      const res = await fetch(url, {
        headers: { 'User-Agent': 'menu-collector/1.0' },
        signal: AbortSignal.timeout(30_000),
      });
      if (res.status === 403 || res.status === 429) {
        throw new StopEverything(`The site asked us to stop (HTTP ${res.status}).`);
      }
      if (res.ok) {
        const text = await res.text();
        failuresInARow = 0;
        return text;
      }
      problem = `HTTP ${res.status}`;
    } catch (err) {
      if (err instanceof StopEverything) throw err;
      problem = err.message;
    } finally {
      lastRequest = Date.now();
    }
    if (attempt === 2) {
      if (++failuresInARow >= 3) throw new StopEverything(`Three pages in a row failed. Last: ${url} (${problem})`);
      throw new Error(problem);
    }
    await sleep(30);
  }
}

const pageFolders = (await readdir(join(DATA, 'raw')).catch(() => [])).filter((d) => /^\d{4}-/.test(d)).sort().reverse();

/** The newest saved copy of a page that is at most maxDays old, or null. */
async function savedPage(fileName, maxDays) {
  for (const day of pageFolders) {
    if (day < addDays(today, -maxDays)) break;
    for (const ending of ['.html.gz', '.html']) {
      const file = join(DATA, 'raw', day, fileName + ending);
      const bytes = await readFile(file).catch(() => null);
      if (!bytes) continue;
      const html = (ending === '.html' ? bytes : gunzipSync(bytes)).toString('utf8');
      return { html, collected_at: (await stat(file)).mtime.toISOString() };
    }
  }
  return null;
}

/**
 * Reads a saved page, or downloads it. Only saves pages we could read.
 * Returns { data, collected_at }, where collected_at is when the page was downloaded.
 */
async function readPage(url, fileName, parse, maxDays = 0) {
  const saved = await savedPage(fileName, maxDays);
  if (saved) return { data: parse(saved.html), collected_at: saved.collected_at };
  const html = await download(url);
  const data = parse(html);
  const file = join(DATA, 'raw', today, `${fileName}.html.gz`);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, gzipSync(html));
  return { data, collected_at: new Date().toISOString() };
}

/** Stops two copies from running together, which would double the requests to UCLA. */
const lockFile = join(DATA, '.collecting');
async function lock() {
  await mkdir(DATA, { recursive: true });
  for (let attempt = 1; ; attempt++) {
    try {
      return await writeFile(lockFile, String(process.pid), { flag: 'wx' });
    } catch (err) {
      if (err.code !== 'EEXIST' || attempt === 2) throw err;
      const pid = Number(await readFile(lockFile, 'utf8'));
      try {
        process.kill(pid, 0); // Signal 0 only asks "is it still running?"
      } catch {
        await rm(lockFile, { force: true }); // Left over from a run that was cut off.
        continue;
      }
      console.log('Menus are already being collected. Try again when that finishes.');
      process.exit(2);
    }
  }
}

async function checkRobots() {
  const text = await download(`${SITE}/robots.txt`);
  let applies = false;
  let lastWasAgent = false;
  for (const line of text.split('\n')) {
    const [key, ...rest] = line.split('#')[0].split(':');
    const value = rest.join(':').trim();
    const k = key.trim().toLowerCase();
    if (k === 'user-agent') {
      applies = (lastWasAgent && applies) || value === '*';
      lastWasAgent = true;
      continue;
    }
    if (k) lastWasAgent = false;
    if (k !== 'disallow' || !applies || !value) continue;
    const rule = value.replace(/\*.*$/, '');
    const paths = ['/menu-item/', '/hours/', ...slugs.map((s) => `/${s}/`)];
    const blocked = paths.find((p) => p.startsWith(rule));
    if (blocked) throw new StopEverything(`robots.txt no longer allows ${blocked}`);
  }
}

const problems = [];
let pagesRead = 0; // menu pages
let stopped = false;
const queue = new Map();
const done = new Set();

async function collectItems() {
  for (const [id, url] of queue) {
    // A Map keeps going when options are added during the loop.
    if (done.has(id)) continue;
    done.add(id);
    try {
      const { data, collected_at } = await readPage(url, id, (h) => ({
        dish: parseDishPage(h), ingredients: parseIngredients(h),
      }), DAYS_BEFORE_DISH_IS_REREAD);
      const source = { item: id, source_url: url, collected_at };
      const allButTime = ({ collected_at: _, ...same }) => same;
      await saveOriginal(join(DATA, 'originals', id), today, { ...source, ...data.dish }, allButTime);
      if (data.ingredients) {
        const record = { ...source, name: data.dish.name, ...data.ingredients };
        await saveOriginal(join(DATA, 'ingredients', id), today, record, allButTime);
      }
      for (const o of data.dish.options ?? []) if (o.item && !queue.has(o.item)) queue.set(o.item, o.source_url);
    } catch (err) {
      if (err instanceof StopEverything) throw err;
      problems.push(`${url}: ${err.message}`);
    }
    if (done.size % 20 === 0) console.log(`  ${done.size} of ${queue.size} items read`);
  }
}

async function collectMenus(menuDate) {
  const { data: hours } = await readPage(`${SITE}/hours/`, 'hours', (h) => parseHoursPage(h, menuDate));
  const listed = [];
  for (const slug of slugs) {
    const url = `${SITE}/${slug}/?date=${menuDate}`;
    try {
      const { data: menu, collected_at } = await readPage(url, `menu-${menuDate}-${slug}`, (h) => parseMenuPage(h, menuDate));
      pagesRead++;
      if (!menu.items.length) continue;
      listed.push(`${LOCATIONS[slug]} ${menu.items.length}`);
      const record = {
        location: LOCATIONS[slug], menu_date: menuDate, source_url: url,
        collected_at, hours: hours?.[slug] ?? null, ...menu,
      };
      // UCLA drops past days from its hours page; that isn't a change worth saving.
      await saveOriginal(join(DATA, 'menus', menuDate, slug), today, record, (r) => (record.hours ? [r.hours, r.items] : r.items));
      for (const i of menu.items) {
        if (i.item) queue.set(i.item, i.source_url);
        else problems.push(`${menuDate} ${LOCATIONS[slug]}: "${i.name}" has no detail page`);
      }
    } catch (err) {
      if (err instanceof StopEverything) throw err;
      problems.push(`${menuDate} ${LOCATIONS[slug]}: ${err.message}`);
    }
  }
  console.log(`${menuDate}: ${listed.join(', ') || 'no menus posted'}`);
}

await lock();
try {
  await checkRobots();
  for (const date of menuDates) await collectMenus(date);
  console.log(`Reading ${queue.size} item pages, at most one every ${SECONDS_BETWEEN_REQUESTS} seconds...`);
  await collectItems();
} catch (err) {
  stopped = true;
  problems.push(`STOPPED EARLY: ${err.message}`);
} finally {
  await rm(lockFile, { force: true });
}

console.log(`\nDone. ${done.size} items read, ${requests} requests made.`);
if (problems.length) {
  console.log(`${problems.length} problem(s):\n- ${problems.join('\n- ')}`);
  // 1: a few pages had trouble. 3: UCLA said stop, or no menu could be read at all.
  process.exitCode = stopped || !pagesRead ? 3 : 1;
}
