// Optional numbers to watch besides calories and protein.
// about: land close to it. atLeast / atMost: a minimum or a limit.
export const GOALS = {
  carbs_g: { label: 'Carbs', kind: 'about', max: 900 },
  fat_g: { label: 'Fat', kind: 'about', max: 400 },
  fiber_g: { label: 'Fiber', kind: 'atLeast', max: 100 },
  added_sugar_g: { label: 'Added sugar', kind: 'atMost', max: 300 },
  saturated_fat_g: { label: 'Saturated fat', kind: 'atMost', max: 150 },
};
export const HINTS = { about: 'about', atLeast: 'at least', atMost: 'at most' };
const ABOUT = 0.1; // carbs and fat count as hit within 10%

export function goalMet(kind, total, target) {
  if (kind === 'atLeast') return total >= target;
  if (kind === 'atMost') return total <= target;
  return Math.abs(total - target) <= target * ABOUT;
}

/** How far off a goal is, as a share of the target. 0 when it's met. */
export function goalMiss(kind, total, target) {
  if (goalMet(kind, total, target)) return 0;
  return Math.abs(total - target) / Math.max(target, 5);
}
