'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { FIRST_TIME, GOALS_KEY, NEXT_KEY, onDevice, recall, remember, thisVisit } from '../../../memory';
import { Meal } from '../../../option';
import { PANELS } from '../../../panels';
import { Digits, Grow } from '../../../parts';
import Scene, { dropAt } from '../../../scene';
import { dateText } from '../../../words';

const Goal = PANELS.goal[1];
const pick = ({ calories, protein, goals }) => ({ calories, protein, goals });

/** "1 food doesn't list its carbs" */
function notes({ gone, notListed }) {
  const foods = (n, one, many) => `${n} ${n === 1 ? `food ${one}` : `foods ${many}`}`;
  return [
    gone > 0 && `${foods(gone, 'is', 'are')} no longer on the menu, so we left ${gone === 1 ? 'it' : 'them'} out.`,
    notListed.carbs > 0 && `${foods(notListed.carbs, 'doesn’t', 'don’t')} list carbs, so the real total is higher.`,
    notListed.fat > 0 && `${foods(notListed.fat, 'doesn’t', 'don’t')} list fat, so the real total is higher.`,
  ].filter(Boolean);
}

export default function Shared({ date, today, day, meals, canFit, profile }) {
  const router = useRouter();
  const [goals, setGoals] = useState(() => pick(profile ?? FIRST_TIME));
  const [open, setOpen] = useState(false);
  const [horizon, setHorizon] = useState(300);
  const [root, sum, list] = [useRef(null), useRef(null), useRef(null)];
  const { total } = day;
  const starts = day.meals.map((_, n) => day.meals.slice(0, n).reduce((t, m) => t + m.items.length, 0));
  const when = date === today ? 'today' : `on ${dateText(date, { weekday: 'long' })}`;

  useEffect(() => { const mine = !profile && recall(onDevice, GOALS_KEY); if (mine?.calories) setGoals(pick({ ...FIRST_TIME, ...mine })); }, []); // eslint-disable-line
  useEffect(() => {
    const place = () => {
      if (!sum.current) return; // Leaving the page can set this off one last time.
      setHorizon(sum.current.offsetHeight);
      list.current.style.setProperty('--drop', `${dropAt(list.current.offsetWidth / 2, root.current.clientWidth).toFixed(1)}px`);
    };
    const watch = new ResizeObserver(place);
    watch.observe(root.current);
    watch.observe(sum.current);
    return () => watch.disconnect();
  }, []);

  /** The home page picks this up and makes options with the same places and dishes. */
  function fit(e) {
    e.preventDefault();
    remember(thisVisit, NEXT_KEY, { do: 'fit', date, meals, goals });
    router.push('/');
  }
  return (
    <section className="stage" data-stage="options" style={{ '--sum': `${horizon}px` }}>
      <Scene stage="options" horizon={horizon} />
      <div className="options" ref={root}>
        <header className="sum" ref={sum}>
          <p className="mono">{dateText(date, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
          <h1>{date < today ? 'What your friend ate' : `Your friend is eating this ${when}`}</h1>
          <p className="totals"><span><Digits value={total.calories} delay={300} /> cal</span> <span><Digits value={total.protein} unit="g" delay={420} /> protein</span> <span><Digits value={total.carbs} unit="g" delay={540} /> carbs</span> <span><Digits value={total.fat} unit="g" delay={660} /> fat</span></p>
        </header>
        <ol className="meals" ref={list} style={{ '--wait': '300ms', '--step': '70ms' }}>
          {day.meals.map((m, n) => <Meal key={m.slot} m={m} order={starts[n]} macros />)}
        </ol>
        <form className="fit" onSubmit={fit}>
          <div className="after">
            {canFit && <button type="button" className="button quiet" aria-expanded={open} onClick={() => setOpen(!open)}>Fit to my goal</button>}
            <Link className="button quiet" href="/">Plan my own day</Link>
          </div>
          <Grow>{open && (
            <div className="fit-goal">
              <p>We&rsquo;ll keep the same places, and as many of the same dishes as your goal allows.</p>
              <Goal form={goals} edit={(change) => setGoals({ ...goals, ...change })} />
              <button className="cta">Show my options</button>
            </div>
          )}</Grow>
        </form>
        {notes(day).length > 0 && <div className="know"><h2 className="hidden">Good to know</h2><ul>{notes(day).map((n) => <li key={n}>{n}</li>)}</ul></div>}
      </div>
    </section>
  );
}
