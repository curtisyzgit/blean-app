'use client';

import { useMemo, useState, useTransition } from 'react';
import { createFood, saveFood, undoChanges } from '../actions';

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
const Message = ({ m }) => (m ? <p role="status" className={m.bad ? 'note bad' : 'note good'}>{m.text}</p> : null);

function Published({ food, field, unit = '' }) {
  if (!food.published || !food.corrected[field]) return null;
  const v = food.published[field];
  return <span className="small">Original: {show(v)}{v === null ? '' : unit}</span>;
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
    run(() => saveFood(food.id, edits, reason), (r) => (r.saved ? 'Saved. Plans will use your version.' : 'Nothing was different, so nothing was saved.'));
  }

  return (
    <form onSubmit={submit} className="form">
      {food.source_url && <a href={food.source_url} target="_blank" rel="noreferrer">Open the source page</a>}
      {food.changedSinceCorrection && <p className="note">The original has changed since you made your correction. Check it&rsquo;s still right.</p>}
      {food.missingAllergens.map((m) => <p className="note" key={m.allergen}>Possible missing allergen: {m.allergen}. {m.because}.</p>)}
      <label>Name<input name="name" value={form.name} onChange={set} required /><Published food={food} field="name" /></label>
      {buildable ? <p className="small">This one has no fixed numbers, because they depend on the ingredients chosen.</p> : (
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
      <label className="check"><input type="checkbox" name="hidden" checked={form.hidden} onChange={set} /> Never use this in plans</label>
      <label>Why are you changing it? (optional)<input name="reason" value={form.reason} onChange={set} maxLength="300" /></label>
      <div className="buttons">
        <button disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
        {Object.keys(food.corrected).length > 0 && (
          <button type="button" className="quiet" disabled={busy} onClick={() => run(() => undoChanges(food.id), () => 'Back to the original.')}>Go back to original</button>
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
        <div className="choice">{['breakfast', 'lunch', 'dinner'].map((m) => (
          <label key={m}><input type="checkbox" checked={form.meals.includes(m)} onChange={() => toggle(m)} /><span>{m[0].toUpperCase() + m.slice(1)}</span></label>
        ))}</div>
      </fieldset>
      <label>Type of food<select name="category" value={form.category} onChange={set}>{Object.entries(categories).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <label>Serving size<input name="serving_size" value={form.serving_size} onChange={set} placeholder="for example 6oz" required /></label>
      <div className="two">{NUMBER_FIELDS.map(([f, label, unit]) => (
        <label key={f}>{label}{unit && ' (g)'}<input name={f} type="number" inputMode="decimal" step="any" min="0" value={form[f]} onChange={set} required /></label>
      ))}</div>
      <label>Allergens<input name="allergens" value={form.allergens} onChange={set} placeholder="Leave blank if you don't know" /></label>
      <label>Link to where you found the numbers<input name="source_url" type="url" value={form.source_url} onChange={set} placeholder="https://" /></label>
      <button disabled={busy}>{busy ? 'Adding…' : 'Add food'}</button>
      <Message m={message} />
    </form>
  );
}

const FILTERS = { all: 'All', look: 'Needs a look', changed: 'Changed or added' };
const needsLook = (f) => f.issues.length > 0 || f.missingAllergens.length > 0 || f.changedSinceCorrection;

export default function Editor({ foods, categories, places, editable }) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [open, setOpen] = useState(null);
  const [adding, setAdding] = useState(false);
  const found = useMemo(() => {
    const words = plain(search).split(/\s+/).filter(Boolean);
    return foods.filter((f) => (filter === 'all' || (filter === 'look' ? needsLook(f) : f.custom || Object.keys(f.corrected).length > 0))
      && words.every((w) => plain(`${f.name} ${f.places.join(' ')}`).includes(w)));
  }, [foods, search, filter]);

  return (
    <>
      {editable
        ? <button className={adding ? 'quiet' : ''} onClick={() => setAdding(!adding)} aria-expanded={adding}>{adding ? 'Close' : '+ Add a food'}</button>
        : <p className="note">Foods can only be changed on your own computer.</p>}
      {adding && <section className="card"><h2>Add a food</h2><AddFood categories={categories} places={places} /></section>}
      <label className="search">Search foods<input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="chicken" /></label>
      <div className="choice">{Object.entries(FILTERS).map(([k, label]) => (
        <label key={k}><input type="radio" name="filter" checked={filter === k} onChange={() => setFilter(k)} /><span>{label}</span></label>
      ))}</div>
      <p className="small">{found.length} {found.length === 1 ? 'food' : 'foods'}{found.length > 60 && ', showing the first 60. Search to narrow it down.'}</p>
      <ul className="foods">{found.slice(0, 60).map((f) => (
        <li key={f.id} className="card">
          <button className="food-row" onClick={() => setOpen(open === f.id ? null : f.id)} aria-expanded={open === f.id}>
            <span><strong>{f.name}</strong><span className="small">{f.places.join(', ')} · {categories[f.category]}</span></span>
            <span className="num">{f.kind === 'build-your-own' ? 'varies' : `${show(f.calories)} cal`}<span className="small">{f.kind === 'build-your-own' ? '' : `${show(f.protein_g)}${f.protein_g === null ? '' : 'g'} protein`}</span></span>
          </button>
          <div className="tags">
            {f.custom && <span>Added by you</span>}
            {Object.keys(f.corrected).length > 0 && <span>Changed by you</span>}
            {f.hidden && <span>Not used in plans</span>}
            {f.issues.map((i) => <span className="warn" key={i}>{i}</span>)}
            {f.missingAllergens.length > 0 && <span className="warn">allergen may be missing</span>}
          </div>
          {open === f.id && editable && <EditFood food={f} categories={categories} />}
        </li>
      ))}</ul>
    </>
  );
}
