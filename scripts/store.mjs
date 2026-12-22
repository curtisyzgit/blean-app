// Saves originals so that an existing file can never be replaced.
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/**
 * Adds `<folder>/<date>.json` unless the newest file already says the same thing.
 * If today's file exists with different content, a numbered file is added instead.
 * Returns the path written, or null when nothing changed.
 */
export async function saveOriginal(folder, date, record, whatMatters) {
  await mkdir(folder, { recursive: true });
  const order = (f) => f.replace('.json', '').split('_').map((p, i) => (i ? p.padStart(4, '0') : p)).join('_');
  const files = (await readdir(folder)).filter((f) => f.endsWith('.json'))
    .sort((a, b) => (order(a) < order(b) ? -1 : 1));
  if (files.length) {
    const newest = JSON.parse(await readFile(join(folder, files.at(-1)), 'utf8'));
    if (JSON.stringify(whatMatters(newest)) === JSON.stringify(whatMatters(record))) return null;
  }
  for (let n = 1; ; n++) {
    const path = join(folder, n === 1 ? `${date}.json` : `${date}_${n}.json`);
    try {
      // "wx" makes the computer refuse if the file already exists.
      await writeFile(path, JSON.stringify(record, null, 2) + '\n', { flag: 'wx' });
      return path;
    } catch (err) {
      if (err.code !== 'EEXIST') throw err;
    }
  }
}
