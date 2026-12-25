// Your calendar. A saved day is added up again from the menu, so its numbers are always real.
import { sql } from './db.mjs';
import { sumPlan } from './planner.mjs';

const isDay = (d) => typeof d === 'string' && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(d) && new Date(`${d}T12:00:00Z`).toISOString().startsWith(d);
export const isMonth = (m) => typeof m === 'string' && /^20\d{2}-(0[1-9]|1[0-2])$/.test(m);

/**
 * What to keep about one option. day: from menuOn(date). request: cleaned. plan: food ids
 * and servings on screen. A meal we had no menu for is kept as a gap and never counted.
 */
export function dayFrom(day, request, plan) {
  const { meals } = sumPlan(day, request, plan);
  const kept = meals.map((m) => ({
    slot: m.slot, place: m.place, calories: m.gap && !m.done ? null : Math.round(m.calories), protein: m.gap && !m.done ? null : Math.round(m.protein),
    ...(m.done && { done: true }), ...(m.assumed && { assumed: true }), ...(m.noMealSwipes && { noMealSwipes: true }),
    items: m.items.map((i) => ({ name: i.name, servings: i.servings, calories: Math.round(i.calories), protein: Math.round(i.protein), carbs: i.more.carbs_g, fat: i.more.fat_g })),
  }));
  // Round only at the end, so the total is the same one shown with the options.
  const sum = (key) => Math.round(meals.reduce((s, m) => s + (m.gap && !m.done ? 0 : m[key]), 0));
  return { calories: sum('calories'), protein: sum('protein'), goal_calories: request.calories, goal_protein: request.protein, meals: kept };
}

/** Saving the same date again replaces it. */
export const keepDay = (userId, date, d) => sql(`insert into saved_days (user_id, day, calories, protein, goal_calories, goal_protein, meals)
  values ($1, $2, $3, $4, $5, $6, $7) on conflict (user_id, day) do update set calories = excluded.calories, protein = excluded.protein,
  goal_calories = excluded.goal_calories, goal_protein = excluded.goal_protein, meals = excluded.meals, updated_at = now()`,
[userId, date, d.calories, d.protein, d.goal_calories, d.goal_protein, JSON.stringify(d.meals)]);

export const forgetDay = async (userId, date) => { if (isDay(date)) await sql('delete from saved_days where user_id = $1 and day = $2', [userId, date]); };

/** Every saved day in one month, such as "2026-12". */
export const daysIn = async (userId, month) => (isMonth(month) ? sql(`select to_char(day, 'YYYY-MM-DD') as day, calories, protein, goal_calories, goal_protein, meals
  from saved_days where user_id = $1 and day >= $2::date and day < $2::date + interval '1 month' order by day`, [userId, `${month}-01`]) : []);
