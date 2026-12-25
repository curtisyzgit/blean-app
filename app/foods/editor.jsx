'use client';

import { useMemo, useState, useTransition } from 'react';
import { createFood, saveFood, undoChanges } from '../actions';
import { Icon } from '../icons';
import { Change, Grow, Segment } from '../parts';
import { nice } from '../words';

const NUMBER_FIELDS = [['calories', 'Calories', ''], ['protein_g', 'Protein', 'g'], ['carbs_g', 'Carbs', 'g'], ['fat_g', 'Fat', 'g']];
const show = (v) => (v === null || v === undefined || v === '' ? 'not published' : Array.isArray(v) ? v.join(', ') : v);
const plain = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

function useSaver() {
  const [message, setMessage] = useState(null);
  const [busy, start] = useTransition();
  const run = (action, done) => start(async () => {
    try {
      const result = await action();
      setMessage(result.error ? { bad: true, text: result.error } : { text: done(result) });
    } catch {
      setMessage({ bad: true, text: 'That did not save. Please try again.' });
    }
  });
  return { message, busy, run };
}
const Message = ({ m }) => (m ? <p role="status" className={m.bad ? 'alert' : 'saved'}>{m.text}</p> : null);

function Published({ food, field, unit = '' }) {
  if (!food.published || !food.corrected[field]) return null;
  const v = food.published[field];
  return <small>Published: {show(v)}{v === null ? '' : unit}</small>;
}

/** Keeps the "Saved" message on screen while the form below refreshes. */
function EditFood({ food, categories }) {
  const saver = useSaver();
  return (
    <>
      <EditForm key={JSON.stringify(food.corrected)} food={food} categories={categories} busy={saver.busy} run={saver.run} />
      <Message m={saver.message} />
    </>
  );
}

function EditForm({ food, categories, busy, run }) {
  const [form, setForm] = useState(() => ({
    name: food.name, serving_size: food.serving_size ?? '', allergens: (food.allergens ?? []).join(', '), category: food.category,
    hidden: food.hidden, reason: '', ...Object.fromEntries(NUMBER_FIELDS.map(([f]) => [f, food[f] ?? ''])),
  }));
  const set = (e) => setForm({ ...form, [e.target.name]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const buildable = food.kind === 'build-your-own';

  function submit(e) {
    e.preventDefault();
    // Send only what was touched, so blank unpublished values don't block saving.
    const before = { ...form, name: food.name, serving_size: food.serving_size ?? '', allergens: (food.allergens ?? []).join(', '), category: food.category, hidden: food.hidden };
    for (const [f] of NUMBER_FIELDS) before[f] = food[f] ?? '';
    const { reason, ...values } = form;
    const edits = Object.fromEntries(Object.entries(values).filter(([k, v]) => String(v) !== String(before[k])));
    run(() => saveFood(food.id, edits, reason), (r) => (r.saved ? 'Saved. Options will use your version.' : 'Nothing was different, so nothing was saved.'));
  }

  return (
    <form onSubmit={submit} className="form">
      {food.changedSinceCorrection && <p className="alert">The published number has changed since you fixed this. Check it&rsquo;s still right.</p>}
      <label>Name<input name="name" value={form.name} onChange={set} required /><Published food={food} field="name" /></label>
      {buildable ? <p className="note">This one has no fixed numbers, because they depend on the ingredients chosen.</p> : (
        <>
          <div className="two">
            {NUMBER_FIELDS.map(([f, label, unit]) => (
              <label key={f}>{label}{unit && ' (g)'}
                <input name={f} type="number" inputMode="decimal" step="any" min="0" value={form[f]} onChange={set} placeholder="not published" />
                <Published food={food} field={f} unit={unit} />
              </label>
            ))}
          </div>
          <label>Serving size<input name="serving_size" value={form.serving_size} onChange={set} placeholder="for example 6oz" /><Published food={food} field="serving_size" /></label>
          <label>Allergens<input name="allergens" value={form.allergens} onChange={set} placeholder="Dairy, Wheat" /><Published food={food} field="allergens" /></label>
        </>
      )}
      <label>Type of food<select name="category" value={form.category} onChange={set}>{Object.entries(categories).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <label className="check"><input type="checkbox" name="hidden" checked={form.hidden} onChange={set} /> Never use this in options</label>
      <label>Why are you changing it? (optional)<input name="reason" value={form.reason} onChange={set} maxLength="300" /></label>
      <div className="form-end">
        <button className="cta small" disabled={busy}>{busy ? 'Saving' : 'Save changes'}</button>
        {Object.keys(food.corrected).length > 0 && (
          <button type="button" className="button quiet" disabled={busy} onClick={() => run(() => undoChanges(food.id), () => 'Back to the published numbers.')}>Go back to the published numbers</button>
        )}
      </div>
    </form>
  );
}

const EMPTY = { name: '', place: 'Epicuria at Ackerman', otherPlace: '', area: 'ackerman', meals: ['lunch'], category: 'main', serving_size: '', calories: '', protein_g: '', carbs_g: '', fat_g: '', allergens: '', source_url: '' };

function AddFood({ categories, places }) {
  const [form, setForm] = useState(EMPTY);
  const { message, busy, run } = useSaver();
  const set = (e) => setForm({ ...form, [e.target.name]: e.target.value });
  const toggle = (m) => setForm({ ...form, meals: form.meals.includes(m) ? form.meals.filter((x) => x !== m) : [...form.meals, m] });
  function submit(e) {
    e.preventDefault();
    const { otherPlace, ...input } = form;
    run(() => createFood({ ...input, place: form.place === 'other' ? otherPlace : form.place }), () => {
      setForm({ ...EMPTY, place: form.place, otherPlace, area: form.area, meals: form.meals });
      return `Added ${form.name}.`;
    });
  }
  return (
    <form onSubmit={submit} className="form">
      <label>Name<input name="name" value={form.name} onChange={set} required /></label>
      <label>Where is it served?
        <select name="place" value={form.place} onChange={set}>{places.map((p) => <option key={p.name}>{p.name}</option>)}<option value="other">Somewhere else…</option></select>
      </label>
      {form.place === 'other' && (
        <div className="two">
          <label>Place name<input name="otherPlace" value={form.otherPlace} onChange={set} required /></label>
          <label>Area<select name="area" value={form.area} onChange={set}><option value="hill">The Hill</option><option value="ackerman">Ackerman</option></select></label>
        </div>
      )}
      <fieldset><legend>Served at</legend>
        <div className="chips">{['breakfast', 'lunch', 'dinner'].map((m) => (
          <button type="button" className="chip" key={m} aria-pressed={form.meals.includes(m)} onClick={() => toggle(m)}>{m[0].toUpperCase() + m.slice(1)}</button>
        ))}</div>
      </fieldset>
      <label>Type of food<select name="category" value={form.category} onChange={set}>{Object.entries(categories).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <label>Serving size<input name="serving_size" value={form.serving_size} onChange={set} placeholder="for example 6oz" required /></label>
      <div className="two">{NUMBER_FIELDS.map(([f, label, unit]) => (
        <label key={f}>{label}{unit && ' (g)'}<input name={f} type="number" inputMode="decimal" step="any" min="0" value={form[f]} onChange={set} required /></label>
      ))}</div>
      <label>Allergens<input name="allergens" value={form.allergens} onChange={set} placeholder="Leave blank if you don't know" /></label>
      <label>Link to where you found the numbers<input name="source_url" type="url" value={form.source_url} onChange={set} placeholder="https://" /></label>
      <div className="form-end"><button className="cta small" disabled={busy}>{busy ? 'Adding' : 'Add food'}</button></div>
      <Message m={message} />
    </form>
  );
}

const KINDS = { main: 'Mains', breakfast: 'Breakfast', salad: 'Salads', side: 'Sides', soup: 'Soups', fruit: 'Fruit', snack: 'Snacks', dessert: 'Desserts', drink: 'Drinks', dressing: 'Sauces' };
const needsLook = (f) => f.issues.length > 0 || f.missingAllergens.length > 0 || f.changedSinceCorrection;
const touched = (f) => f.custom || Object.keys(f.corrected).length > 0;
const FACTS = [['protein_g', 'Protein'], ['carbs_g', 'Carbs'], ['fat_g', 'Fat'], ['fiber_g', 'Fiber'], ['added_sugar_g', 'Added sugar'], ['saturated_fat_g', 'Saturated fat']];
const has = (v) => v !== null && v !== undefined;
/** How much of a food's calories come from protein, from 0 to 1. */
const share = (f) => (f.calories > 0 ? Math.min(1, ((f.protein_g ?? 0) * 4) / f.calories) : 0);
const PAGE = 40;

function Details({ food, categories, editable }) {
  const [fixing, setFixing] = useState(false);
  const { estimate: e } = food;
  const counted = e && Math.round(e.listed.calories * e.factor);
  return (
    <div className="food-more">
      {food.kind === 'build-your-own' ? <p>The numbers depend on what you choose to put in it.</p> : (
        <dl>{FACTS.filter(([k]) => has(food[k])).map(([k, label]) => <div key={k}><dt>{label}</dt><dd>{Math.round(food[k] * 10) / 10}g</dd></div>)}</dl>
      )}
      {e && <p>Published: {nice(e.listed.calories)} cal. We count {nice(counted)}, {e.why === 'meat' ? 'because we add 25% to meat scooped after cooking' : `going by photos from ${e.people} students`}.</p>}
      {touched(food) && food.published && <p>We changed something here. Published: {show(food.published.calories)} cal, {show(food.published.protein_g)}{has(food.published.protein_g) && 'g'} protein.</p>}
      {food.issues.map((i) => <p className="alert" key={i}>Something looks off: {i}.</p>)}
      <p>{food.serving_size && `One serving is ${food.serving_size}${/^\d+$/.test(food.serving_size) ? ' item' : ''}. `}{food.allergens?.length ? `Listed allergens: ${food.allergens.join(', ')}.` : 'No allergens are listed.'} Lists can be wrong, so ask the staff if you have an allergy.</p>
      {food.missingAllergens.map((m) => <p className="alert" key={m.allergen}>{m.allergen} may be missing from that list. {m.because}.</p>)}
      <div className="food-do">
        {food.source_url && <a className="link" href={food.source_url} target="_blank" rel="noreferrer">See where the numbers come from<Icon name="out" size={16} /></a>}
        {editable && <button type="button" className="link" aria-expanded={fixing} onClick={() => setFixing(!fixing)}>{fixing ? 'Close' : 'Fix something'}</button>}
      </div>
      {editable && <Grow>{fixing && <EditFood food={food} categories={categories} />}</Grow>}
    </div>
  );
}

export default function Editor({ foods, categories, places, editable }) {
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState('all');
  const [sort, setSort] = useState('name');
  const [open, setOpen] = useState(null);
  const [adding, setAdding] = useState(false);
  const [most, setMost] = useState(PAGE);
  const found = useMemo(() => {
    const words = plain(search).split(/\s+/).filter(Boolean);
    const list = foods.filter((f) => (kind === 'all' || (kind === 'look' ? needsLook(f) : kind === 'changed' ? touched(f) : f.category === kind))
      && words.every((w) => plain(`${f.name} ${f.places.join(' ')}`).includes(w)));
    // Tiny foods can look high in protein by accident, so they go last.
    return sort === 'name' ? list : [...list].sort((a, b) => (b.calories >= 60 ? share(b) : 0) - (a.calories >= 60 ? share(a) : 0));
  }, [foods, search, kind, sort]);
  const pick = (set) => (v) => { set(v); setMost(PAGE); setOpen(null); };
  const chips = [['all', 'All'], ...Object.entries(KINDS), ...(editable ? [['look', 'Needs a look'], ['changed', 'Changed or added']] : [])];

  return (
    <>
      <header className="foods-head">
        <div><h1>Foods</h1><p className="lead">Every food we know, with the numbers each place publishes.</p></div>
        {editable && <button type="button" className="button" onClick={() => setAdding(!adding)} aria-expanded={adding}><Icon name={adding ? 'close' : 'more'} />{adding ? 'Close' : 'Add a food'}</button>}
      </header>
      {editable && <Grow>{adding && <AddFood categories={categories} places={places} />}</Grow>}
      <label className="foods-search"><Icon name="search" size={22} /><span className="hidden">Search foods</span><input type="search" value={search} onChange={(e) => pick(setSearch)(e.target.value)} placeholder="Try chicken, or Café 1919" autoComplete="off" /></label>
      <div className="chips foods-kinds" role="group" aria-label="Kind of food">{chips.map(([k, label]) => <button type="button" className="chip" key={k} aria-pressed={kind === k} onClick={() => pick(setKind)(k)}>{label}</button>)}</div>
      <div className="foods-count"><p role="status"><Change id={String(found.length)}>{nice(found.length)} {found.length === 1 ? 'food' : 'foods'}</Change></p>
        <Segment label="Order" options={[['name', 'A to Z'], ['protein', 'Most protein']]} value={sort} onPick={pick(setSort)} /></div>
      {found.length === 0 ? <p className="foods-none">Nothing by that name yet. Try a shorter word.</p> : <p className="note">Fuller circles get more of their calories from protein.</p>}
      <ul className="foods">{found.slice(0, most).map((f, i) => (
        <li key={f.id} data-open={open === f.id || undefined}>
          <button type="button" className="food" onClick={() => setOpen(open === f.id ? null : f.id)} aria-expanded={open === f.id}>
            <span className="orb" style={{ '--fill': share(f), '--i': Math.min(i, 14) }} aria-hidden="true">{share(f) > 0.02 && <i />}</span>
            <span className="food-name"><b>{f.name}</b><span>{f.places.join(', ')}{f.issues.length > 0 && <em>Number looks off</em>}{f.hidden && <em>Not used in options</em>}</span></span>
            {f.kind === 'build-your-own' ? <span className="food-numbers"><b>Varies</b></span> : <span className="food-numbers"><b>{has(f.calories) ? `${nice(f.calories)} cal` : 'Not published'}</b><span>{has(f.protein_g) ? `${nice(f.protein_g)}g protein` : ''}</span></span>}
            <Icon name="down" />
          </button>
          <Grow>{open === f.id && <Details food={f} categories={categories} editable={editable} />}</Grow>
        </li>
      ))}</ul>
      {found.length > most && <div className="foods-more"><button type="button" className="button" onClick={() => setMost(most + PAGE)}>Show {Math.min(PAGE, found.length - most)} more</button></div>}
    </>
  );
}
