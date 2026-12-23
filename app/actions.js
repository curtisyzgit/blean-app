'use server';

import { checkBotId } from 'botid/server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { FORM, RULES, checkMessage, currentForm, menuFor, practiceForm, readForm } from '../lib/box.mjs';
import { askWithinLimits, claudeStatus } from '../lib/claude.mjs';
import { dayFrom, daysIn, forgetDay, keepDay } from '../lib/days.mjs';
import { InputError, addFood, resetFood, saveChanges } from '../lib/foods.mjs';
import { today } from '../lib/limits.mjs';
import { deletePerson, getPerson, practiceSignIn, signInWith, signOut } from '../lib/person.mjs';
import { checkPhoto, photoRequest, practicePhoto, readPhoto, removePhotoNumber, savePhotoNumbers } from '../lib/photos.mjs';
import { PlanError, findSwaps, makePlans } from '../lib/planner.mjs';
import { saveProfile } from '../lib/profile.mjs';
import { cleanRequest, isFoodId } from '../lib/request.mjs';
import { SAY } from '../lib/tags.mjs';
import { menuOn } from '../lib/today.mjs';
import { canEdit } from './can-edit';

const NO_MENU = { error: 'There is no saved menu for that date.' };

function tryPlanning(work) {
  try {
    return work();
  } catch (err) {
    if (err instanceof PlanError) return { error: err.message };
    throw err;
  }
}

/** Names for the foods someone asked for, so the page can show them as tags. */
function namesIn(request, day) {
  const wanted = new Set(Object.values(request.likes).flatMap((l) => l.foods));
  return Object.fromEntries(day.places.flatMap((p) => p.entries).filter((e) => wanted.has(e.food.id)).map((e) => [e.food.id, e.food.name]));
}

/** Three options from the settings, tags or buttons. Never uses Claude. */
export async function planDay(date, request) {
  const day = await menuOn(date);
  if (!day) return NO_MENU;
  const clean = cleanRequest(request);
  return tryPlanning(() => ({ ...makePlans(day, clean), request: clean, names: namesIn(clean, day) }));
}

/** What's on screen, as sent by the page: just slots, places, food ids and servings. */
const mealsFrom = (plan) => (Array.isArray(plan) ? plan : []).slice(0, 4).map((m) => ({
  slot: String(m?.slot), place: String(m?.place),
  items: (Array.isArray(m?.items) ? m.items : []).slice(0, 10).map((i) => ({ id: String(i?.id), servings: i?.servings })),
}));

export async function swapsFor(date, request, plan, slot, itemId) {
  const day = await menuOn(date);
  if (!day) return NO_MENU;
  return tryPlanning(() => ({ options: findSwaps(day, cleanRequest(request), mealsFrom(plan), slot, itemId) }));
}

/** Puts one option on your calendar. The numbers are added up again here, from the menu. */
export async function saveDay(date, request, plan) {
  const person = await getPerson();
  if (!person) return { stop: 'signIn' };
  const day = await menuOn(date);
  if (!day) return NO_MENU;
  const kept = tryPlanning(() => dayFrom(day, cleanRequest(request), mealsFrom(plan)));
  if (kept.error) return kept;
  await keepDay(person.id, date, kept);
  return { saved: true };
}
export async function removeDay(date) {
  const person = await getPerson();
  if (person) await forgetDay(person.id, date);
}
export async function myMonth(month) {
  const person = await getPerson();
  return person ? daysIn(person.id, month) : [];
}

/** Vercel's bot check. If the check itself is down we carry on, because sign-in and the limits still protect Claude. */
async function looksLikeBot() {
  if (!process.env.VERCEL) return false;
  try { return (await checkBotId()).isBot; } catch (err) { console.error('The bot check did not work:', err); return false; }
}

/** Checks everything that must be true before Claude is used. */
async function readyForClaude() {
  if (claudeStatus() === 'off' || !signInWith()) return { stop: 'notReady' };
  const person = await getPerson();
  if (!person) return { stop: 'signIn' };
  if (await looksLikeBot()) return { stop: 'bot' };
  return { person };
}

/**
 * The Claude box. request: what's on screen now. Returns options with the request they
 * came from, one question to tap, or a fixed message.
 */
export async function askBox(date, request, message) {
  const problem = checkMessage(message);
  if (problem) return { say: problem };
  const { person, stop } = await readyForClaude();
  if (stop) return { say: SAY[stop], stop };
  const day = await menuOn(date);
  if (!day) return NO_MENU;

  const base = cleanRequest(request);
  const typed = String(message).trim();
  const menu = menuFor(day);
  const current = currentForm(base, menu);
  const content = JSON.stringify({ current, message: typed });
  const result = await askWithinLimits(person.code, 'message', { system: [RULES, menu.text], content, form: FORM, length: content.length },
    { practice: () => practiceForm(typed, current, menu, day) });
  if (result.stop) return { say: SAY[result.stop], stop: result.stop, left: result.left };

  const { left, answer } = result;
  const read = answer.refused ? { kind: 'off_topic' } : readForm(answer.form, { base, message: typed, day, menu });
  if (read.kind === 'off_topic') return { say: SAY.offTopic, left };
  if (read.kind === 'support') return { support: true, left };
  if (read.kind === 'question') return { question: read.question, left };
  const planned = tryPlanning(() => makePlans(day, read.request));
  if (planned.error) return { say: planned.error, left };
  return { ...planned, notes: [...read.notes, ...planned.notes], request: read.request, names: namesIn(read.request, day), left };
}

/** meal: { place, items: [{ id, servings }] }. photo: a shrunken JPEG as base64 text. */
export async function readFoodPhoto(date, meal, photo) {
  const { person, stop } = await readyForClaude();
  if (stop) return { say: SAY[stop], stop };
  // Photos are of food you're having now, so only today's or yesterday's menu makes sense.
  const yesterday = new Date(Date.parse(`${today()}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  if (![today(), yesterday].includes(date)) return { say: 'Photos only work for today’s food.' };
  const day = await menuOn(date);
  const place = day?.places.find((p) => p.name === meal?.place);
  const items = (Array.isArray(meal?.items) ? meal.items : []).slice(0, 8).map((i) => ({
    food: isFoodId(i?.id) ? place?.entries.find((e) => e.food.id === i.id)?.food : null, servings: i?.servings,
  }));
  if (!items.length || items.some((i) => !i.food?.calories || !Number.isInteger(i.servings) || i.servings < 1 || i.servings > 6)) return { say: 'This menu has changed. Please get new options.' };
  const checked = checkPhoto(photo);
  if (checked.error) return { say: checked.error };

  const result = await askWithinLimits(person.code, 'photo', photoRequest(checked.data, items.map((i) => i.food)), { imageTokens: checked.tokens, practice: () => practicePhoto(items) });
  if (result.stop) return { say: SAY[result.stop], stop: result.stop, left: result.left };
  const { left, answer } = result;
  const read = answer.refused ? { kind: 'not_food' } : readPhoto(answer.form, items, place);
  if (read.kind === 'not_food') return { say: 'I couldn’t find food in that photo.', left };
  if (read.kind === 'unclear') return { say: 'I couldn’t see these foods well enough. Try again from above, in good light.', left };
  await savePhotoNumbers(person.id, date, read.items);
  return { items: read.items.map(({ ratio, ...i }) => i), left };
}

export async function rememberGoals(settings) {
  const person = await getPerson();
  if (person) await saveProfile(person.id, settings);
}
export async function removePhoto(id) {
  const person = await getPerson();
  if (person && /^\d{1,15}$/.test(String(id))) await removePhotoNumber(person.id, String(id));
  revalidatePath('/calendar');
}
export async function startPractice() {
  await practiceSignIn();
}
export async function leave() {
  await signOut();
  redirect('/');
}
export async function deleteAccount() {
  const person = await getPerson();
  if (!person) return;
  await deletePerson(person.id);
  await signOut().catch(() => {}); // Their sign-in is already gone.
  redirect('/?deleted=yes');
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
