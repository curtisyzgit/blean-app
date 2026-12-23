'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { GOALS, HINTS } from '../lib/goals.mjs';
import { MAX_CALORIES, MAX_PROTEIN, MIN_CALORIES, MIN_PROTEIN } from '../lib/request.mjs';
import { DIETS } from '../lib/tastes.mjs';
import { Icon } from './icons';
import { Segment } from './parts';
import { SLOT_NAMES, dateText, nice } from './words';

const CAN_SKIP = ['breakfast', 'snack'];

/** A number with − and + buttons. Hold one down to go faster, or tap the number and type. */
function Stepper({ label, value, step, least, most, unit = '', small, onChange }) {
  const [typing, setTyping] = useState(null);
  const latest = useRef(value);
  const timer = useRef(0);
  useEffect(() => { latest.current = value; }, [value]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const fit = (n) => Math.min(most, Math.max(least, n));
  function nudge(way) {
    latest.current = fit((way > 0 ? Math.floor(latest.current / step) + 1 : Math.ceil(latest.current / step) - 1) * step);
    onChange(latest.current);
  }
  function hold(way) {
    nudge(way);
    let wait = 420;
    const again = () => { nudge(way); wait = Math.max(45, wait * 0.72); timer.current = setTimeout(again, wait); };
    timer.current = setTimeout(again, wait);
  }
  const stop = () => clearTimeout(timer.current);
  const button = (way, name) => (
    <button type="button" className="round" aria-label={`${way > 0 ? 'More' : 'Less'} ${label.toLowerCase()}`} disabled={way > 0 ? value >= most : value <= least}
      onPointerDown={(e) => { if (e.button === 0) hold(way); }} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => { if (e.detail === 0) nudge(way); }}><Icon name={name} /></button>
  );
  function finish() {
    const n = Math.round(Number(typing?.replace(/[^\d.]/g, '')));
    if (typing !== null && typing.trim() !== '' && Number.isFinite(n)) onChange(fit(n));
    setTyping(null);
  }
  return (
    <div className={`stepper${small ? ' small' : ''}`}>
      {button(-1, 'less')}
      <label>
        <span className="stepper-number"><input inputMode="numeric" size={5} value={typing ?? nice(value)} aria-label={label} onFocus={(e) => { setTyping(String(value)); const field = e.target; requestAnimationFrame(() => field.select()); }}
          onChange={(e) => setTyping(e.target.value)} onBlur={finish} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } }} />{unit && <small>{unit}</small>}</span>
        {!small && <span className="mono">{label}</span>}
      </label>
      {button(1, 'more')}
    </div>
  );
}

/** A sensible starting point when you begin to watch something. The sources are on the Know your numbers page. */
function startingPoint(key, { calories, protein, goals }) {
  const left = Math.max(0, calories - protein * 4);
  const grams = {
    carbs_g: goals.fat_g !== undefined ? (left - goals.fat_g * 9) / 4 : (left * 0.6) / 4,
    fat_g: goals.carbs_g !== undefined ? (left - goals.carbs_g * 4) / 9 : (left * 0.4) / 9,
    fiber_g: 30, added_sugar_g: (calories * 0.06) / 4, saturated_fat_g: (calories * 0.06) / 9,
  }[key];
  return Math.max(0, Math.round(grams));
}

function Goal({ form, edit }) {
  const watch = (key, value) => {
    const goals = { ...form.goals };
    if (value === null) delete goals[key]; else goals[key] = value;
    edit({ goals });
  };
  const on = Object.keys(GOALS).filter((k) => form.goals[k] !== undefined);
  return (
    <>
      <div className="steppers">
        <Stepper label="Calories" value={form.calories} step={50} least={MIN_CALORIES} most={MAX_CALORIES} onChange={(calories) => edit({ calories })} />
        <Stepper label="Protein" unit="g" value={form.protein} step={5} least={MIN_PROTEIN} most={MAX_PROTEIN} onChange={(protein) => edit({ protein })} />
      </div>
      <div className="chips" role="group" aria-label="More to watch">
        {Object.entries(GOALS).map(([k, g]) => (
          <button type="button" className="chip" key={k} aria-pressed={form.goals[k] !== undefined} onClick={() => watch(k, form.goals[k] === undefined ? startingPoint(k, form) : null)}>{g.label}</button>
        ))}
      </div>
      {on.length > 0 && <ul className="watching">{on.map((k) => (
        <li key={k}><span>{GOALS[k].label}, {HINTS[GOALS[k].kind]}</span><Stepper small label={GOALS[k].label} unit="g" value={form.goals[k]} step={5} least={0} most={GOALS[k].max} onChange={(n) => watch(k, n)} /></li>
      ))}</ul>}
      <p className="panel-note"><Link className="link" href="/numbers">Not sure? Know your numbers</Link></p>
    </>
  );
}

function Meals({ form, edit, restaurants }) {
  const chains = restaurants.filter((r) => r.area === 'ackerman');
  return (
    <>
      <ul className="meal-rows">{Object.entries(SLOT_NAMES).map(([slot, name]) => (
        <li key={slot}><span>{name}</span>
          <Segment label={`Where are you having ${slot}?`} value={form.meals[slot]} onPick={(area) => edit({ meals: { [slot]: area } })}
            options={[['hill', 'The Hill'], ['ackerman', 'Ackerman'], ...(CAN_SKIP.includes(slot) || form.meals[slot] === null ? [[null, 'Skip']] : [])]} />
        </li>
      ))}</ul>
      {Object.values(form.meals).includes('ackerman') && (
        <p className="panel-note">{chains.map((r) => (
          <span key={r.name}><b>{r.name}</b>{r.noMealSwipes && <span className="badge">No meal swipes</span>}{!r.hasFoods && ' Nutrition not added yet'}</span>
        ))}</p>
      )}
    </>
  );
}

function Diet({ form, edit }) {
  return (
    <>
      <div className="chips" role="radiogroup" aria-label="Diet">
        {[[null, 'Anything'], ...Object.entries(DIETS).map(([k, d]) => [k, d.label])].map(([k, label]) => (
          <button type="button" role="radio" className="chip" key={label} aria-checked={form.diet === k} onClick={() => edit({ diet: k })}>{label}</button>
        ))}
      </div>
      <label className="field"><span className="mono">Leave out</span>
        <input type="text" maxLength="500" placeholder="mushrooms, fish" value={form.dislikes} onChange={(e) => edit({ dislikes: e.target.value })} /></label>
      <p className="panel-note">{form.diet ? 'Uses UCLA’s own labels, so places that don’t label foods, like Panda Express, are left out. ' : ''}Don’t rely on this for allergies.</p>
    </>
  );
}

function Day({ form, edit, dates, today }) {
  return (
    <div className="day-strip" role="radiogroup" aria-label="Day">
      {dates.map((d) => (
        <button type="button" role="radio" key={d} aria-checked={form.date === d} onClick={() => edit({ date: d })}>
          <span className="mono">{d === today ? 'Today' : dateText(d, { weekday: 'short' })}</span><b>{dateText(d, { day: 'numeric' })}</b>
        </button>
      ))}
    </div>
  );
}

export const PANELS = { goal: ['Goal', Goal], meals: ['Meals', Meals], diet: ['Diet', Diet], day: ['Today', Day] };
