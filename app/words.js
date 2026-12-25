// Small helpers for showing numbers, names and dates.
export const nice = (n) => Math.round(n).toLocaleString('en-US');
export const signed = (n) => (Math.round(n) === 0 ? 'same' : `${n > 0 ? '+' : '−'}${nice(Math.abs(n))}`);
export const SLOT_NAMES = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack' };

export const dateText = (iso, options) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { ...options, timeZone: 'UTC' });
export const dayName = (iso, today) => (iso === today ? 'Today' : `${dateText(iso, { weekday: 'short' })} ${Number(iso.slice(8))}`);

export function amount(i) {
  const size = i.total_oz !== null ? `${i.total_oz} oz` : `${i.serving_size}${/^\d+$/.test(i.serving_size ?? '') ? ' item' : ''}`;
  return i.servings > 1 ? `${i.servings} servings, ${size} in total` : `1 serving, ${size}`;
}

/** Why Google sent someone back without signing them in, in plain words. */
export const signInProblem = ({ error, error_description: about }) => (!error ? null
  : error === 'ucla_only' || /ucla/i.test(String(about ?? '')) ? 'That isn’t a UCLA account. Please choose the one ending in ucla.edu.'
    : 'Sign-in didn’t finish. Please try again and choose your UCLA account.');

/** The big line on the home page. Each visit gets one of these at random. */
export const HEADLINES = [
  'Hit your protein at the dining halls',
  'Plan your calories before you swipe',
  'Know what to eat before you walk in',
  'Your whole day of eating, sorted',
  'Three ways to eat well today',
  'Bulk or cut on a meal plan',
  'Make every swipe count',
  'Today’s menu, built around your goal',
];
/** Only makes sense when there's a box to type in. */
const ASKING = 'What do you feel like eating?';
export function pickHeadline(typing) {
  const list = typing ? [...HEADLINES, ASKING] : HEADLINES;
  return list[Math.floor(Math.random() * list.length)];
}
