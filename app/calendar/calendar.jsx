'use client';

import Link from 'next/link';
import { useState } from 'react';
import { myMonth, removeDay } from '../actions';
import { Icon } from '../icons';
import { Change, Digits, calm } from '../parts';
import { monthPicture } from '../picture';
import ShareSheet from '../share';
import { SLOT_NAMES, dateText, nice } from '../words';

const pad = (n) => String(n).padStart(2, '0');
const moved = (month, by) => { const [y, m] = month.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + by, 1)); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`; };
const monthName = (month, today) => dateText(`${month}-01`, { month: 'long', ...(month.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }) });

/** A month of orbs. fill(date) says how full each one is, from 0 to 1. */
export function Month({ month, today, picked, onPick, fill, label }) {
  const [y, m] = month.split('-').map(Number);
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const before = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  return (
    <div className="month">
      {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <span className="mono" key={d} aria-hidden="true">{d[0]}</span>)}
      {Array.from({ length: count }, (_, i) => {
        const date = `${month}-${pad(i + 1)}`;
        const full = fill(date);
        const inside = <><span className="orb" style={{ '--fill': full, '--i': i }}>{full > 0 && <i />}</span><span>{i + 1}</span></>;
        const first = i === 0 ? { gridColumnStart: before + 1 } : undefined;
        if (!onPick) return <span className="day" key={date} style={first}>{inside}</span>;
        return <button type="button" className="day" key={date} style={first} aria-pressed={picked === date} aria-current={date === today ? 'date' : undefined} aria-label={label(date)} onClick={() => onPick(date)}>{inside}</button>;
      })}
    </div>
  );
}

/** Only a picture of what a month could look like: no numbers, and hidden from screen readers. */
export function Sample({ month }) {
  return <div aria-hidden="true"><Month month={month} fill={(d) => { const n = Number(d.slice(8)); return n % 7 === 6 ? 0 : 0.7 + 0.3 * Math.sin(n * 1.7) ** 2; }} /></div>;
}

function Day({ date, day, today, canPlan, onRemove }) {
  const [sure, setSure] = useState(false);
  const plan = canPlan.includes(date) && <Link className="button" href={`/?day=${date}`}>{day ? 'Plan it again' : 'Plan this day'}</Link>;
  return (
    <aside className="day-panel" aria-live="polite">
      <div className="day-sky">
        <p className="mono">{date === today ? 'Today' : dateText(date, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
        {day ? (
          <div className="day-totals">
            <p><Digits value={day.calories} delay={120} /><span>of {nice(day.goal_calories)} calories</span></p>
            <p><Digits value={day.protein} unit="g" delay={320} /><span>of {nice(day.goal_protein)}g protein</span></p>
          </div>
        ) : <p className="day-empty">{date > today ? 'Nothing planned yet' : 'Nothing saved'}</p>}
      </div>
      <div className="day-meals">
        {day && <ul>{day.meals.map((m) => (
          <li key={m.slot}>
            <div><h3>{SLOT_NAMES[m.slot]}</h3><b>{m.calories === null ? 'Not counted' : nice(m.calories)}</b></div>
            <p>{m.done && !m.items.length ? (m.assumed ? 'Already eaten, our guess' : 'Already eaten') : m.place}{m.noMealSwipes && <span className="badge">No meal swipes</span>}</p>
            {m.items.length > 0 && <p className="day-foods">{m.items.map((i) => `${i.name}${i.servings > 1 ? ` ×${i.servings}` : ''}`).join(', ')}</p>}
          </li>
        ))}</ul>}
        {!day && !plan && <p className="note">Get options for a day, then tap Save this day.</p>}
        <div className="day-do">{plan}
          {day && <button type="button" className="button quiet" onBlur={() => setSure(false)} onClick={() => (sure ? onRemove(date) : setSure(true))}><Change id={String(sure)} fit>{sure ? 'Tap again to remove' : 'Remove'}</Change></button>}
        </div>
      </div>
    </aside>
  );
}

export default function Calendar({ today, start, canPlan }) {
  const thisMonth = today.slice(0, 7);
  const [month, setMonth] = useState(thisMonth);
  const [months, setMonths] = useState({ [thisMonth]: start }); // what we've loaded so far
  const best = (list, m) => (list.find((d) => d.day === today) ?? list.at(-1))?.day ?? (m === thisMonth ? today : `${m}-01`);
  const [picked, setPicked] = useState(() => best(start, thisMonth));
  const [sharing, setSharing] = useState(null);
  const days = months[month] ?? [];
  const eaten = days.filter((d) => d.day <= today); // Planned days aren't in the photo until they come.
  const find = (date) => days.find((d) => d.day === date);

  function pick(date) {
    setPicked(date);
    // On a phone the numbers can be below the screen, so slide just far enough to show them.
    setTimeout(() => document.querySelector('.day-sky')?.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' }), 60);
  }
  async function go(by) {
    const next = moved(month, by);
    setMonth(next);
    setPicked(best(months[next] ?? [], next));
    if (months[next]) return;
    const list = await myMonth(next).catch(() => null);
    if (!list) return;
    setMonths((all) => ({ ...all, [next]: list }));
    setPicked((now) => (now.startsWith(next) && list.length ? best(list, next) : now));
  }
  async function remove(date) {
    const before = months;
    setMonths({ ...months, [month]: days.filter((d) => d.day !== date) });
    await removeDay(date).catch(() => setMonths(before));
  }
  const average = (key) => nice(days.reduce((s, d) => s + d[key], 0) / days.length);
  return (
    <div className="cal">
      <section>
        <header>
          <h1><Change id={month}>{monthName(month, today)}</Change></h1>
          <button type="button" className="round" aria-label="Month before" disabled={month <= '2026-12'} onClick={() => go(-1)}><Icon name="back" /></button>
          <button type="button" className="round" aria-label="Month after" disabled={month >= moved(thisMonth, 1)} onClick={() => go(1)}><Icon name="next" /></button>
        </header>
        <p className="lead">{!months[month] ? <span className="shimmer">Finding your days</span> : days.length === 0 ? 'Nothing saved this month yet.' : `${days.length} ${days.length === 1 ? 'day' : 'days'} saved, averaging ${average('calories')} calories and ${average('protein')}g of protein.`}</p>
        <Month key={`${month}-${Boolean(months[month])}`} month={month} today={today} picked={picked} onPick={pick} fill={(d) => { const x = find(d); return x ? Math.min(1, x.calories / x.goal_calories) : 0; }}
          label={(d) => `${dateText(d, { weekday: 'long', month: 'long', day: 'numeric' })}, ${find(d) ? `${nice(find(d).calories)} calories` : 'nothing saved'}`} />
        {/* One day alone isn't much of a month. */}
        {eaten.length > 1 && <button type="button" className="button month-share" onClick={() => setSharing({ month, days: eaten, today })}><Icon name="share" />Share my month</button>}
        <ShareSheet what={sharing} title="Share your month" draw={monthPicture} file={`bruin-lean-${sharing?.month}`} onClose={() => setSharing(null)} />
      </section>
      <Day key={`${picked}-${Boolean(find(picked))}`} date={picked} day={find(picked)} today={today} canPlan={canPlan} onRemove={remove} />
    </div>
  );
}
