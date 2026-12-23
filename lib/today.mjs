// Loads a day's menu with everyone's photo results applied.
import { hasDatabase } from './db.mjs';
import { loadDay, savedDates } from './foods.mjs';
import { photoRatios } from './photos.mjs';

let saved = { at: 0, ratios: {} };
/** Photo results change slowly, so look them up at most every ten minutes. */
export async function currentRatios() {
  if (!hasDatabase() || Date.now() - saved.at < 600_000) return saved.ratios;
  try {
    saved = { at: Date.now(), ratios: await photoRatios() };
  } catch (err) {
    console.error('Could not read photo results:', err.message);
    saved = { at: Date.now() - 540_000, ratios: saved.ratios }; // Options still work. Try again in a minute.
  }
  return saved.ratios;
}

/** Returns null when there's no saved menu for that date. */
export async function menuOn(date) {
  if (typeof date !== 'string' || !(await savedDates()).includes(date)) return null;
  return loadDay(date, await currentRatios());
}
