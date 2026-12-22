'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { GOALS, HINTS } from '../lib/goals.mjs';
import { planDay, swapsFor } from './actions';

const nice = (n) => Math.round(n).toLocaleString('en-US');
const signed = (n) => (Math.round(n) === 0 ? 'same' : `${n > 0 ? '+' : '−'}${nice(Math.abs(n))}`);
const AREAS = [['hill', 'The Hill'], ['ackerman', 'Ackerman']];
const CAN_SKIP = ['breakfast', 'snack'];
const SLOTS = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack' };

function dayName(iso, today) {
  const text = new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
  return iso === today ? `Today, ${text}` : text;
}

function amount(i) {
  const size = i.total_oz !== null ? `${i.total_oz} oz` : `${i.serving_size}${/^\d+$/.test(i.serving_size ?? '') ? ' item' : ''}`;
  return i.servings > 1 ? `${i.servings} servings (${size} total)` : `1 serving (${size})`;
}

const AllergenNote = ({ i }) => (i.missingAllergens.length > 0 ? (
  <p className="warn-text">Ingredients also mention {i.missingAllergens.join(', ').toLowerCase()}, which UCLA&rsquo;s allergen list leaves out.</p>
) : null);

/** Two or more choices shown side by side, where one is always picked. */
function Choice({ name, label, options, value, onPick }) {
  return (
    <div className="choice" role="radiogroup" aria-label={label}>
      {options.map(([v, text]) => (
        <label key={text}><input type="radio" name={name} checked={value === v} onChange={() => onPick(v)} /><span>{text}</span></label>
      ))}
    </div>
  );
}

function MealPicker({ slot, spot, onPick }) {
  const name = SLOTS[slot];
  return (
    <fieldset className="meal">
      <legend>{name}</legend>
      {CAN_SKIP.includes(slot) && (
        <Choice name={`${slot}-having`} label={`Are you having ${slot}?`} options={[[true, 'Yes'], [false, 'No']]}
          value={spot !== null} onPick={(yes) => onPick(yes ? spot ?? 'hill' : null)} />
      )}
      {spot !== null && <Choice name={`${slot}-spot`} label={`Where are you having ${slot}?`} options={AREAS} value={spot} onPick={onPick} />}
    </fieldset>
  );
}

const goalText = (g) => `${HINTS[GOALS[g.key].kind]} ${nice(g.target)}g`;

/** "Breakfast and lunch on the Hill, dinner at Ackerman, no snack" */
function describeMeals(meals) {
  const at = (area) => Object.keys(SLOTS).filter((s) => meals[s] === area);
  const list = (names) => names.join(', ').replace(/, ([^,]*)$/, ' and $1');
  const parts = [
    at('hill').length && `${list(at('hill'))} on the Hill`, at('ackerman').length && `${list(at('ackerman'))} at Ackerman`,
    at(null).length && `no ${list(at(null)).replace(' and ', ' or ')}`,
  ].filter(Boolean).join(', ');
  return parts[0].toUpperCase() + parts.slice(1);
}

function Item({ i, watching, onSwap }) {
  return (
    <li className="item">
      <div className="item-text">
        <span className="food">{i.source_url ? <a href={i.source_url} target="_blank" rel="noreferrer">{i.name}</a> : i.name}</span>
        <span className="small">{amount(i)}{i.corrected && ' · corrected by you'}{i.custom && ' · added by you'}</span>
        <span className="small numbers">{nice(i.calories)} cal · {nice(i.protein)}g protein{watching.map((k) => ` · ${i.more[k] === null ? 'unknown' : `${nice(i.more[k])}g`} ${GOALS[k].label.toLowerCase()}`)}</span>
        <AllergenNote i={i} />
      </div>
      <button type="button" className="swap" onClick={onSwap} aria-label={`Swap ${i.name}`}>Swap</button>
    </li>
  );
}

function Plan({ plan, n, asked, hidden, onSwap }) {
  return (
    <article id={`plan-${n}`} className={`card plan${hidden ? ' not-on-phone' : ''}`} aria-label={`Option ${n}`}>
      <header className="plan-top">
        <h2>Option {n}</h2>
        <div className="totals">
          <div><strong>{nice(plan.total.calories)}</strong> cal</div>
          <div><strong>{nice(plan.total.protein)}g</strong> protein</div>
        </div>
      </header>
      {plan.goals.length > 0 && (
        <ul className="goals">{plan.goals.map((g) => (
          <li key={g.key} className={g.ok ? 'fits' : 'misses'}>
            <strong>{nice(g.total)}g</strong> {GOALS[g.key].label.toLowerCase()} <span>({goalText(g)}{g.ok ? '' : ', missed'})</span>
            {g.unknown > 0 && <span className="small">{g.unknown} {g.unknown === 1 ? "food doesn't" : "foods don't"} list this, so the real total is probably higher.</span>}
          </li>
        ))}</ul>
      )}
      {!plan.caloriesOk && <p className="note">This option is more than 5% away from your {nice(asked.calories)} calories.</p>}
      {!plan.proteinOk && <p className="note">This option is short of your {nice(asked.protein)}g of protein.</p>}
      {plan.meals.map((m) => (
        <section key={m.slot}>
          <div className="row meal-head">
            <h3>{SLOTS[m.slot]} <span>at {m.place}</span></h3>
            <span className="num">{m.gap ? 'about ' : ''}{nice(m.calories)} cal</span>
          </div>
          {m.noMealSwipes && <p className="badge">No meal swipes</p>}
          {m.status === 'closed' && <p className="warn-text">Listed as closed for {m.slot} on this date.</p>}
          {m.status === 'unknown' && !m.gap && <p className="small">We don&rsquo;t have hours for this date. Check before you go.</p>}
          {m.gap
            ? <p className="small">Aim for about {nice(m.calories)} calories and {nice(m.protein)}g protein. Not included in the totals above.</p>
            : <ul>{m.items.map((i) => <Item key={i.id} i={i} watching={plan.goals.map((g) => g.key)} onSwap={() => onSwap(m.slot, i)} />)}</ul>}
          {m.placeNote && <p className="small">{m.placeNote}</p>}
        </section>
      ))}
    </article>
  );
}

function SwapSheet({ swap, asked, onChoose, onClose }) {
  const dialog = useRef(null);
  useEffect(() => {
    if (swap) dialog.current?.showModal();
    else dialog.current?.close();
  }, [swap]);
  return (
    <dialog ref={dialog} className="sheet" aria-labelledby="sheet-title"
      // Browsers report "closed" a moment late, so ignore it if another swap is already open.
      onClose={() => { if (!dialog.current?.open) onClose(); }}
      onClick={(e) => { if (e.target === dialog.current) onClose(); }}>
      {swap && (
        <div className="sheet-body">
          <div className="sheet-top">
            <div>
              <h2 id="sheet-title">Swap {swap.item.name}</h2>
              <p className="small">Now {nice(swap.item.calories)} cal · {nice(swap.item.protein)}g protein</p>
            </div>
            <button type="button" className="quiet" onClick={onClose}>Close</button>
          </div>
          <div aria-live="polite">
            {!swap.options && !swap.error && <p className="lead">Finding swaps…</p>}
            {swap.error && <p className="note bad">{swap.error}</p>}
            {swap.options?.length === 0 && <p className="note">There&rsquo;s nothing else like this at the same place.</p>}
          </div>
          <ul>
            {swap.options?.map((o) => (
              <li key={o.item.id}>
                <button type="button" className="option" onClick={() => onChoose(o)}>
                  <span className="option-name">{o.item.name}</span>
                  <span className="small">{amount(o.item)} · {nice(o.item.calories)} cal ({signed(o.change.calories)}) · {nice(o.item.protein)}g protein ({signed(o.change.protein)})</span>
                  {o.removed.length > 0 && <span className="small">Also takes off {o.removed.join(', ')}</span>}
                  <span className={o.plan.caloriesOk && o.plan.proteinOk && o.plan.goals.every((g) => g.ok) ? 'fits' : 'misses'}>
                    Day becomes {nice(o.plan.total.calories)} cal, {nice(o.plan.total.protein)}g protein
                    {!o.plan.caloriesOk && ` · off your ${nice(asked.calories)} cal`}{!o.plan.proteinOk && ` · under ${nice(asked.protein)}g protein`}
                    {o.plan.goals.filter((g) => !g.ok).map((g) => ` · ${nice(g.total)}g ${GOALS[g.key].label.toLowerCase()} (${goalText(g)})`)}
                  </span>
                  <AllergenNote i={o.item} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </dialog>
  );
}

export default function Planner({ dates, today, restaurants }) {
  const [form, setForm] = useState({
    calories: '2800', protein: '140', dislikes: '', date: dates[0], goals: {},
    meals: { breakfast: 'hill', lunch: 'hill', dinner: 'hill', snack: 'hill' },
  });
  const [answer, setAnswer] = useState(null);
  const [editing, setEditing] = useState(true);
  const [shown, setShown] = useState(0);
  const [swap, setSwap] = useState(null); // { plan, item, options | error }
  const [toast, setToast] = useState(null); // { text, before } after a swap
  const [busy, start] = useTransition();
  const latestSwap = useRef(0);
  const set = (e) => setForm({ ...form, [e.target.name]: e.target.value });
  const setGoal = (e) => setForm({ ...form, goals: { ...form.goals, [e.target.name]: e.target.value } });

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 10_000);
    return () => clearTimeout(timer);
  }, [toast]);

  function submit(e) {
    e.preventDefault();
    const asked = form;
    start(async () => {
      let result;
      try {
        result = await planDay(asked);
      } catch {
        result = { error: 'Something went wrong. Please try again.' };
      }
      setAnswer({ ...result, asked });
      setToast(null);
      setShown(0);
      if (result.plans) {
        setEditing(false);
        window.scrollTo({ top: 0 });
      }
    });
  }

  async function openSwap(planIndex, slot, item) {
    const id = ++latestSwap.current;
    const about = { plan: planIndex, item };
    setSwap(about);
    const onScreen = answer.plans[planIndex].meals.filter((m) => !m.gap)
      .map((m) => ({ slot: m.slot, place: m.place, items: m.items.map(({ id: food, servings }) => ({ id: food, servings })) }));
    let result;
    try {
      result = await swapsFor(answer.asked, onScreen, slot, item.id);
    } catch {
      result = { error: 'Could not load swaps. Please try again.' };
    }
    // Ignore a slow answer if the sheet was closed or another food was tapped.
    if (latestSwap.current === id) setSwap({ ...about, ...result });
  }
  function closeSwap() {
    latestSwap.current++;
    setSwap(null);
  }
  function choose(option) {
    setAnswer({ ...answer, plans: answer.plans.map((p, i) => (i === swap.plan ? option.plan : p)) });
    setToast({ text: `Swapped ${swap.item.name} for ${option.item.name}.`, before: answer.plans });
    closeSwap();
  }

  const asked = answer?.asked;
  const leftOut = Object.entries(answer?.excluded ?? {});
  return (
    <>
      {editing ? (
        <>
          <h1>What are you aiming for?</h1>
          <p className="lead">Get three ways to hit it with real food at UCLA. Not sure of your numbers? <Link href="/learn">Find them here</Link>.</p>
          {answer?.error && <p className="note bad" role="alert">{answer.error}</p>}
          <form className="card form" onSubmit={submit}>
            <div className="two">
              <label>Calories<input name="calories" type="number" inputMode="numeric" min="1200" max="6000" required value={form.calories} onChange={set} /></label>
              <label>Protein (grams)<input name="protein" type="number" inputMode="numeric" min="20" max="400" required value={form.protein} onChange={set} /></label>
            </div>
            <details className="more-goals">
              <summary>More to watch (optional)</summary>
              <div className="two">
                {Object.entries(GOALS).map(([k, g]) => (
                  <label key={k}>{g.label}<span className="small">Grams, {HINTS[g.kind]}</span>
                    <input name={k} type="number" inputMode="numeric" min="0" max={g.max} value={form.goals[k] ?? ''} onChange={setGoal} /></label>
                ))}
              </div>
            </details>
            <label>Foods you dislike
              <input name="dislikes" type="text" maxLength="500" placeholder="mushrooms, fish" value={form.dislikes} onChange={set} />
              <span className="small">Separate with commas. Don&rsquo;t rely on this for allergies.</span>
            </label>
            <div className="meals">
              {Object.keys(SLOTS).map((slot) => (
                <MealPicker key={slot} slot={slot} spot={form.meals[slot]}
                  onPick={(spot) => setForm({ ...form, meals: { ...form.meals, [slot]: spot } })} />
              ))}
              {Object.values(form.meals).includes('ackerman') && (
                <ul className="spots">{restaurants.filter((r) => r.area === 'ackerman').map((r) => (
                  <li key={r.name}><span>{r.name}{!r.hasFoods && <span className="small"> · nutrition not added yet</span>}</span>
                    {r.noMealSwipes && <span className="badge">No meal swipes</span>}</li>
                ))}</ul>
              )}
            </div>
            <label>Day
              <select name="date" value={form.date} onChange={set}>{dates.map((d) => <option key={d} value={d}>{dayName(d, today)}</option>)}</select>
            </label>
            <button disabled={busy}>{busy ? 'Finding options…' : 'Show my options'}</button>
            {answer?.plans && <button type="button" className="quiet" onClick={() => { setForm(asked); setEditing(false); }}>Back to my options</button>}
          </form>
        </>
      ) : (
        <div className="asked">
          <div>
            <h1>{dayName(asked.date, today)}</h1>
            <p className="small">{nice(asked.calories)} cal · {nice(asked.protein)}g protein{asked.dislikes.trim() && ` · avoiding ${asked.dislikes.trim()}`}</p>
            <p className="small">{describeMeals(asked.meals)}</p>
          </div>
          <button type="button" className="quiet" onClick={() => setEditing(true)}>Change</button>
        </div>
      )}

      {answer?.plans && !editing && (
        <>
          {answer.notes.map((n) => <p className="note" key={n}>{n}</p>)}
          <div className="plan-picker" role="group" aria-label="Choose an option">
            {answer.plans.map((p, i) => (
              <button type="button" key={i} aria-pressed={shown === i} onClick={() => setShown(i)}>
                Option {i + 1}<span>{nice(p.total.calories)} cal</span>
              </button>
            ))}
          </div>
          <div className="plans">
            {answer.plans.map((p, i) => <Plan key={i} plan={p} n={i + 1} asked={asked} hidden={shown !== i} onSwap={(slot, item) => openSwap(i, slot, item)} />)}
          </div>
          {leftOut.length > 0 && (
            <details className="small"><summary>Foods left out of these options</summary>
              <ul>{leftOut.map(([why, n]) => <li key={why}>{n} because: {why}</li>)}</ul>
            </details>
          )}
          <p className="small">Numbers are published estimates from UCLA Dining and each restaurant. If you have an allergy, check with dining staff: allergen lists can be incomplete.</p>
        </>
      )}
      <div className="toast-area" role="status">
        {toast && !editing && (
          <div className="toast">
            <span>{toast.text}</span>
            <button type="button" onClick={() => { setAnswer({ ...answer, plans: toast.before }); setToast(null); }}>Undo</button>
          </div>
        )}
      </div>
      <SwapSheet swap={swap} asked={asked} onChoose={choose} onClose={closeSwap} />
    </>
  );
}
