import { connection } from 'next/server';
import { loadRestaurants, savedDates } from '../lib/foods.mjs';
import Planner from './planner';

export default async function Page() {
  await connection(); // Read the saved menus fresh on every visit.
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
  const all = await savedDates();
  const upcoming = all.filter((d) => d >= today);
  const dates = upcoming.length ? upcoming : all.slice(-1);
  if (!dates.length) return <p className="note">No menus saved yet.</p>;
  const restaurants = (await loadRestaurants()).map((r) => ({
    name: r.name, area: r.area, noMealSwipes: r.acceptsMealSwipes === false, hasFoods: r.items.length > 0,
  }));
  return <Planner dates={dates} today={today} restaurants={restaurants} />;
}
