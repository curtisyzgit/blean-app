// What this browser remembers: your goals, and what to carry on with after going to another page.
export const GOALS_KEY = 'blean-goals';
export const NEXT_KEY = 'blean-next';
export const FIRST_TIME = { calories: 2800, protein: 140, dislikes: '', goals: {}, diet: null, meals: { breakfast: 'hill', lunch: 'hill', dinner: 'hill', snack: 'hill' } };

export const recall = (store, key) => { try { return JSON.parse(store().getItem(key)); } catch { return null; } };
export const remember = (store, key, value) => { try { if (value === null) store().removeItem(key); else store().setItem(key, JSON.stringify(value)); } catch { /* Private browsing: it just won't be remembered. */ } };
export const onDevice = () => window.localStorage;
export const thisVisit = () => window.sessionStorage;
