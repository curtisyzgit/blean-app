'use client';

import { useEffect, useRef, useState } from 'react';
import { GOALS, HINTS } from '../lib/goals.mjs';
import { SAY } from '../lib/tags.mjs';
import { Icon } from './icons';
import { Digits, Grow, Segment } from './parts';
import Photo from './photo';
import { dropAt } from './scene';
import { SLOT_NAMES, amount, nice } from './words';

const STACKED = 900; // Under this width meals sit in one column. The CSS uses the same number.
const URGENT = [SAY.allergy, SAY.floor, SAY.ceiling];

/** The meal you'd probably eat next, judging by the clock in Los Angeles. */
function upNext(plan, isToday) {
  const ahead = plan.meals.filter((m) => !m.done);
  const hour = isToday ? Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: 'America/Los_Angeles' }).format(new Date())) : 0;
  const slot = hour < 11 ? 'breakfast' : hour < 16 ? 'lunch' : hour < 21 ? 'dinner' : 'snack';
  const order = Object.keys(SLOT_NAMES);
  return (ahead.find((m) => order.indexOf(m.slot) >= order.indexOf(slot)) ?? ahead[0] ?? plan.meals[0]).slot;
}

/** "Spicy and chicken, like you asked" */
function reason(labels) {
  if (labels.includes('You asked for it')) return 'You asked for it';
  const [first, ...rest] = labels;
  return `${[first, ...rest.map((l) => l.toLowerCase())].join(' and ')}, like you asked`;
}

function Item({ i, labels, watching, onSwap }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="item">
      <button type="button" className="item-main" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="item-name">{labels.length > 0 ? <mark>{i.name}</mark> : i.name}</span>
        <span className="item-facts">{nice(i.calories)} cal, {nice(i.protein)}g protein</span>
        {/* The listed number always sits next to ours when they differ. */}
        {i.estimate && <span className="item-facts">Listed as {nice(i.estimate.listed.calories)} cal, {nice(i.estimate.listed.protein)}g</span>}
        {labels.length > 0 && <span className="item-why">{reason(labels)}</span>}
        {i.missingAllergens.length > 0 && <span className="item-warn">Ingredients also mention {i.missingAllergens.join(', ').toLowerCase()}, which UCLA&rsquo;s allergen list leaves out</span>}
      </button>
      <button type="button" className="round" onClick={onSwap} aria-label={`Swap ${i.name}`}><Icon name="swap" /></button>
      <Grow>{open && (
        <div className="item-more">
          <p>{amount(i)}{i.corrected && ', corrected by us'}{i.custom && ', added by us'}</p>
          {i.estimate && <p>{i.estimate.why === 'meat' ? 'We count plain meat 25% higher, since it may be weighed raw.' : `Adjusted using photos from ${i.estimate.people} students.`}</p>}
          {watching.length > 0 && <p>{watching.map((k) => `${i.more[k] === null ? 'Unknown' : `${nice(i.more[k])}g`} ${GOALS[k].label.toLowerCase()}`).join(', ')}</p>}
          {i.source_url && <a className="link" href={i.source_url} target="_blank" rel="noreferrer">Where this number comes from<Icon name="out" size={15} /></a>}
        </div>
      )}</Grow>
    </li>
  );
}

function Meal({ m, order, look, why, watching, onSwap, onLook, photo }) {
  const labels = why.filter((w) => !w.id).map((w) => w.label);
  return (
    <article className="meal" data-look={look || undefined} style={{ '--i': order }} onPointerEnter={(e) => { if (e.pointerType === 'mouse') onLook(); }} onFocus={onLook} aria-label={SLOT_NAMES[m.slot]}>
      <p className="meal-slot"><span>{SLOT_NAMES[m.slot]}{labels.length > 0 && <em>{labels.join(', ')}</em>}</span><span>{m.gap ? 'About ' : ''}{nice(m.calories)} cal</span></p>
      <h3>{m.done ? 'Already eaten' : m.place}</h3>
      {m.noMealSwipes && <p><span className="badge">No meal swipes</span></p>}
      {m.status === 'closed' && <p className="meal-warn">Listed as closed for {m.slot} on this date</p>}
      {m.status === 'unknown' && !m.gap && <p className="meal-note">We don&rsquo;t have hours for this date, so check before you go.</p>}
      {m.done && m.assumed && <p className="meal-note">We don&rsquo;t know what you had, so we counted a usual {m.slot}. Type the calories to be exact.</p>}
      {m.gap && !m.done && <p className="meal-note">There&rsquo;s no menu here yet. Aim for about {nice(m.calories)} calories and {nice(m.protein)}g of protein. This isn&rsquo;t in the totals above.</p>}
      {!m.gap && <ul>{m.items.map((i) => <Item key={i.id} i={i} labels={why.filter((w) => w.id === i.id).map((w) => w.label)} watching={watching} onSwap={() => onSwap(m.slot, i)} />)}</ul>}
      {m.placeNote && <p className="meal-note">{m.placeNote}</p>}
      {photo && !m.gap && <Photo key={m.items.map((i) => i.id).join()} meal={m} {...photo} onEaten={(ate) => photo.onEaten(m.slot, ate)} />}
    </article>
  );
}

/** Three options for the day. The meals hang from the horizon, and the orange rolls to the one you look at. */
export default function Options({ answer, shown, setShown, request, tags, date, today, busy, photo, onHorizon, onSun, onAway, onSwap, onRemoveTag, onOthers, onStartOver }) {
  const plan = answer.plans[shown];
  const [leaving, setLeaving] = useState(false);
  const [look, setLook] = useState(null);
  const [step, setStep] = useState(0); // The totals land first (1) and the meals a blink later (2), so the sunrise never stutters.
  const [root, sum, list, end] = [useRef(null), useRef(null), useRef(null), useRef(null)];
  const looking = plan.meals.some((m) => m.slot === look) ? look : upNext(plan, date === today);
  const slots = plan.meals.map((m) => m.slot).join();

  useEffect(() => {
    if (step === 2) return undefined;
    const timer = setTimeout(() => setStep(step + 1), 40);
    return () => clearTimeout(timer);
  }, [step]);
  useEffect(() => {
    if (step === 0) return undefined;
    function place() {
      const wide = root.current.clientWidth;
      const stacked = wide < STACKED;
      onHorizon(sum.current.offsetHeight);
      // Measure every meal first and move them after, because switching back and forth is slow.
      const meals = [...(list.current?.children ?? [])].map((el) => ({ el, left: list.current.offsetLeft + el.offsetLeft, width: el.offsetWidth }));
      meals.forEach(({ el, left, width }, n) => {
        // Clear the curve at the end of the heading that is furthest from the middle.
        const far = Math.max(Math.abs(left - wide / 2), Math.abs(left + width * 0.6 - wide / 2));
        el.style.setProperty('--drop', stacked ? '0px' : `${dropAt(far, wide).toFixed(1)}px`);
        if (slots.split(',')[n] === looking) onSun(stacked ? null : left + 30);
      });
    }
    let frame = 0;
    // This also runs once at the start, one frame after the options appear, which keeps that first frame light.
    const watch = new ResizeObserver(() => { frame ||= requestAnimationFrame(() => { frame = 0; place(); }); });
    watch.observe(root.current);
    watch.observe(sum.current);
    return () => { cancelAnimationFrame(frame); watch.disconnect(); };
  }, [step, slots, looking, onHorizon, onSun]); // eslint-disable-line
  useEffect(() => {
    if (step < 2) return undefined;
    // The box at the bottom slides away once you scroll past the options. The area being
    // watched is everything above the middle of the screen, so even a big jump is noticed.
    const watch = new IntersectionObserver(([e]) => onAway(e.isIntersecting), { rootMargin: '100000px 0px -62% 0px' });
    watch.observe(end.current);
    return () => { watch.disconnect(); onAway(false); };
  }, [step, onAway]); // eslint-disable-line

  function pick(n) {
    if (n === shown || leaving) return;
    setLeaving(true);
    setTimeout(() => { setShown(n); setLeaving(false); }, 130);
  }
  const eaten = plan.meals.filter((m) => m.done).reduce((s, m) => s + m.calories, 0);
  const urgent = answer.notes.filter((n) => URGENT.includes(n));
  const notes = answer.notes.filter((n) => !URGENT.includes(n));
  const leftOut = Object.entries(answer.excluded ?? {});

  return (
    <div className="options" ref={root} aria-busy={busy} data-leaving={leaving || undefined}>
      {step > 0 && <header className="sum" ref={sum}>
        <Segment className="on-sky" label="Which option?" value={shown} onPick={pick} options={answer.plans.map((p, i) => [i, `Option ${i + 1}`])} />
        <h2 className="hidden">Option {shown + 1}</h2>
        <div className="totals">
          <p><span className="mono">Calories</span><Digits value={plan.total.calories} delay={420} /></p>
          <p><span className="mono">Protein</span><Digits value={plan.total.protein} unit="g" delay={940} /></p>
        </div>
        <div className="sum-more">
          {eaten > 0 && <p>Still to eat, after about {nice(eaten)} calories so far</p>}
          {!plan.caloriesOk && <p>More than 5% away from your {nice(request.calories)} calories</p>}
          {!plan.proteinOk && <p>Short of your {nice(request.protein)}g of protein</p>}
          {plan.missed.map((x) => <p key={x}>{x}</p>)}
          {plan.goals.length > 0 && (
            <ul className="watched">{plan.goals.map((g) => (
              <li key={g.key} data-ok={g.ok || undefined}><b>{nice(g.total)}g</b> {GOALS[g.key].label.toLowerCase()} <span>{HINTS[GOALS[g.key].kind]} {nice(g.target)}g{g.ok ? '' : ', missed'}{g.unknown > 0 ? `, ${g.unknown} not listed` : ''}</span></li>
            ))}</ul>
          )}
          {tags.length > 0 && (
            <ul className="tags" aria-label="What we understood">{tags.map((t) => (
              <li key={t.key}><button type="button" disabled={busy} onClick={() => onRemoveTag(t.key)} aria-label={`Remove ${t.text}`}>{t.text}<Icon name="close" size={13} /></button></li>
            ))}</ul>
          )}
          {urgent.map((n) => <p className="alert" key={n}>{n}</p>)}
        </div>
      </header>}
      {step > 1 && <>
      <div className="meals" ref={list} key={shown} style={{ '--n': plan.meals.length }}>
        {plan.meals.map((m, n) => <Meal key={m.slot} m={m} order={n} look={m.slot === looking} why={plan.why.filter((w) => w.slot === m.slot)} watching={plan.goals.map((g) => g.key)} photo={photo} onSwap={onSwap} onLook={() => setLook(m.slot)} />)}
      </div>
      <div className="after" ref={end}>
        <button type="button" className="button" disabled={busy} onClick={onOthers}><Icon name="shuffle" />Show 3 different ones</button>
        <button type="button" className="button quiet" disabled={busy} onClick={onStartOver}>Start over</button>
      </div>
      {(notes.length > 0 || leftOut.length > 0) && (
        <div className="know">
          {notes.length > 0 && <><h3>Good to know</h3><ul>{notes.map((n) => <li key={n}>{n}</li>)}</ul></>}
          {leftOut.length > 0 && <details><summary>Foods left out of these options</summary><ul>{leftOut.map(([why, n]) => <li key={why}>{n} because of {/^(your|turned)/.test(why) ? why : `this: ${why}`}</li>)}</ul></details>}
        </div>
      )}
      </>}
    </div>
  );
}
