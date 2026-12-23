// Your usual goals, remembered between visits when you're signed in.
import { sql } from './db.mjs';
import { MAX_CALORIES, MAX_PROTEIN, MIN_CALORIES, MIN_PROTEIN, cleanRequest } from './request.mjs';

/** Keeps only the everyday settings, not one day's cravings. */
export function everyday(raw) {
  const { calories, protein, goals, dislikes, diet, meals } = cleanRequest(raw);
  const inRange = (n, least, most, usual) => (n >= least && n <= most ? Math.round(n) : usual);
  return { calories: inRange(calories, MIN_CALORIES, MAX_CALORIES, 2800), protein: inRange(protein, MIN_PROTEIN, MAX_PROTEIN, 140), goals, dislikes, diet, meals };
}
export async function loadProfile(userId) {
  const [row] = await sql('select settings from profiles where user_id = $1', [userId]);
  return row ? everyday(row.settings) : null;
}
export const saveProfile = (userId, settings) => sql(`insert into profiles (user_id, settings) values ($1, $2)
  on conflict (user_id) do update set settings = excluded.settings, updated_at = now()`, [userId, JSON.stringify(everyday(settings))]);
