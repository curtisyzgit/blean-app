import { connection } from 'next/server';
import { claudeStatus } from '../lib/claude.mjs';
import { loadRestaurants, savedDates } from '../lib/foods.mjs';
import { today as todayInLA } from '../lib/limits.mjs';
import { signInWith } from '../lib/person.mjs';
import { accountsOn, typingOn } from '../lib/ready.mjs';
import { menuOn } from '../lib/today.mjs';
import Planner from './planner';
import { whoIsHere } from './who';
import { pickHeadline } from './words';

export const maxDuration = 60; // Claude can take a little while.

/** A few real main dishes to show further down the page, taking turns between places. */
async function dishesOn(date) {
  const { places } = await menuOn(date);
  const lists = places.map((p) => p.entries.filter(({ food: f }) => f.category === 'main' && !f.hidden && f.calories >= 250 && f.calories <= 900 && f.name.length <= 24 && !f.issues?.length)
    .map(({ food: f }) => ({ name: f.name, place: p.name.replace(' at Hedrick', ''), calories: f.calories }))).filter((l) => l.length);
  const mixed = Array.from({ length: 4 }, (_, i) => lists.map((l) => l[(i * 3) % l.length])).flat();
  return mixed.filter((d, i) => mixed.findIndex((x) => x.name === d.name) === i).slice(0, 9);
}

export default async function Page({ searchParams }) {
  await connection(); // Read the saved menus fresh on every visit.
  const [all, restaurants, { signedIn, profile = null }, search] = await Promise.all([savedDates(), loadRestaurants(), whoIsHere(), searchParams]);
  const today = todayInLA();
  const upcoming = all.filter((d) => d >= today);
  const dates = upcoming.length ? upcoming : all.slice(-1);
  if (!dates.length) return <p>No menus saved yet.</p>;
  const box = typingOn() ? claudeStatus() : 'off';
  // Quiet days have very few dishes, so look a few days ahead for more.
  let dishes = [];
  for (const d of dates) { dishes = await dishesOn(d); if (dishes.length >= 5) break; }
  return (
    <Planner headline={pickHeadline(box !== 'off')} dishes={dishes} dates={dates} today={today} who={{ signedIn, profile }} box={box} signInWith={signInWith()} deleted={accountsOn() && Boolean(search.deleted)} day={dates.includes(search.day) ? search.day : dates[0]} open={search.open === 'goal' ? 'goal' : null}
      problem={accountsOn() && search.error ? { error: String(search.error), error_description: String(search.error_description ?? '') } : null}
      restaurants={restaurants.map((r) => ({ name: r.name, area: r.area, noMealSwipes: r.acceptsMealSwipes === false, hasFoods: r.items.length > 0 }))} />
  );
}
