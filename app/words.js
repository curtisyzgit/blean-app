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
