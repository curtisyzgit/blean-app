// The page a friend opens from a link. The day is written in the link, and its numbers are added up from the menu.
import { cache } from 'react';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { savedDates } from '../../../../lib/foods.mjs';
import { today as todayInLA } from '../../../../lib/limits.mjs';
import { sharedDay } from '../../../../lib/planner.mjs';
import { readShare } from '../../../../lib/share.mjs';
import { menuOn } from '../../../../lib/today.mjs';
import { whoIsHere } from '../../../who';
import { dateText, nice } from '../../../words';
import Shared from './shared';

const find = cache(async (date, code) => {
  const meals = readShare(code);
  const menu = meals && await menuOn(date);
  const day = menu && sharedDay(menu, meals);
  return day ? { day, meals } : null;
});

export async function generateMetadata({ params }) {
  const { date, code } = await params;
  const found = await find(date, code);
  if (!found) return { title: 'Not here' };
  const { total, meals } = found.day;
  const mains = meals.filter((m, _, all) => m.slot !== 'snack' || all.length === 1).map((m) => m.items[0].name);
  const title = mains.length > 2 ? `${mains.slice(0, 2).join(', ')} and more` : mains.join(' and ');
  const description = `${dateText(date, { weekday: 'long', month: 'long', day: 'numeric' })} at UCLA: ${nice(total.calories)} calories and ${nice(total.protein)}g of protein.`;
  // The words show up in the chat. Search engines are asked to leave these pages out.
  return { title, description, robots: { index: false }, openGraph: { title, description, siteName: 'Bruin Lean', type: 'website', locale: 'en_US', images: ['/opengraph-image.jpg'] } };
}

export default async function SharedPage({ params }) {
  await connection();
  const { date, code } = await params;
  const [found, dates, who] = await Promise.all([find(date, code), savedDates(), whoIsHere()]);
  if (!found) notFound();
  const today = todayInLA();
  return <Shared date={date} today={today} day={found.day} meals={found.meals} canFit={date >= today && dates.includes(date)} profile={who.profile ?? null} />;
}
