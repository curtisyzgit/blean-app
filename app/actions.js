'use server';

import { revalidatePath } from 'next/cache';
import { InputError, addFood, loadDay, resetFood, saveChanges, savedDates } from '../lib/foods.mjs';
import { GOALS } from '../lib/goals.mjs';
import { PlanError, findSwaps, makePlans } from '../lib/planner.mjs';
import { canEdit } from './can-edit';

const readInput = (input) => ({
  calories: Number(input.calories), protein: Number(input.protein),
  dislikes: String(input.dislikes ?? '').slice(0, 500),
  meals: Object.fromEntries(['breakfast', 'lunch', 'dinner', 'snack'].map((s) => [s, input.meals?.[s] ? String(input.meals[s]) : null])),
  // A blank goal means "don't watch this", which is different from 0.
  goals: Object.fromEntries(Object.keys(GOALS).filter((k) => String(input.goals?.[k] ?? '').trim() !== '').map((k) => [k, Number(input.goals[k])])),
});

async function withMenu(date, work) {
  if (!(await savedDates()).includes(date)) return { error: 'There is no saved menu for that date.' };
  try {
    return work(await loadDay(date));
  } catch (err) {
    if (err instanceof PlanError) return { error: err.message };
    throw err;
  }
}

export async function planDay(input) {
  return withMenu(input?.date, (day) => makePlans(day, readInput(input)));
}

/** plan: just the slots, places, food ids and servings now on screen. */
export async function swapsFor(input, plan, slot, itemId) {
  const meals = (Array.isArray(plan) ? plan : []).slice(0, 4).map((m) => ({
    slot: String(m?.slot), place: String(m?.place),
    items: (Array.isArray(m?.items) ? m.items : []).slice(0, 10).map((i) => ({ id: String(i?.id), servings: i?.servings })),
  }));
  return withMenu(input?.date, (day) => ({ options: findSwaps(day, readInput(input), meals, slot, itemId) }));
}

async function edit(change) {
  // The page hides these buttons too, but anyone could call this directly.
  if (!canEdit()) return { error: 'Foods can only be changed on your own computer.' };
  try {
    const saved = await change();
    revalidatePath('/foods');
    return { saved: saved.length };
  } catch (err) {
    if (err instanceof InputError) return { error: err.message };
    throw err;
  }
}

export async function saveFood(id, edits, reason) {
  return edit(() => saveChanges(String(id), Object(edits), reason));
}
export async function undoChanges(id) {
  return edit(() => resetFood(String(id)));
}
export async function createFood(input) {
  return edit(() => addFood(Object(input)));
}
