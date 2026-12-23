'use client';

import { useRef, useState } from 'react';
import { MAX_CALORIES, MAX_PROTEIN, MIN_CALORIES, MIN_PROTEIN } from '../lib/request.mjs';
import { Digits, useSeen } from './parts';
import { nice } from './words';

/** The most protein we can plan for: 60% of the calories, at 4 calories a gram. */
const mostProtein = (calories) => Math.min(MAX_PROTEIN, Math.floor((calories * 0.6) / 4 / 5) * 5);

/** An ordinary browser slider, with the orange rolling along where its handle would be. */
function Slider({ label, unit = '', value, least, most, step, onChange }) {
  const [moved, setMoved] = useState(false);
  return (
    <div className="slider" data-moved={moved || undefined} style={{ '--at': ((value - least) / (most - least)).toFixed(4) }}>
      <p aria-hidden="true"><span className="mono">{label}</span><Digits value={value} unit={unit} /></p>
      <div className="slide">
        <i className="slide-track"><i /></i>
        <span className="slide-orange"><img src="/art/orange-small.webp" alt="" width="56" height="56" draggable="false" /></span>
        <input type="range" aria-label={label} aria-valuetext={unit ? `${nice(value)} grams` : `${nice(value)} calories`} min={least} max={most} step={step} value={value} onChange={(e) => { setMoved(true); onChange(Number(e.target.value)); }} />
      </div>
    </div>
  );
}

/** Your goal for the day. These are the same numbers as Goal in the box. */
export default function Sliders({ form, edit, busy, onGo }) {
  const box = useRef(null);
  const seen = useSeen(box, '0px 0px -16% 0px');
  function setCalories(calories) {
    const most = mostProtein(calories);
    edit({ calories, ...(form.protein > most && { protein: most }) });
  }
  const setProtein = (protein) => edit({ protein: Math.min(protein, mostProtein(form.calories)) });
  return (
    <div className="goal" ref={box} data-seen={seen || undefined}>
      <h2>Set your goal</h2>
      <Slider label="Calories" value={form.calories} least={MIN_CALORIES} most={MAX_CALORIES} step={50} onChange={setCalories} />
      <Slider label="Protein" unit="g" value={form.protein} least={MIN_PROTEIN} most={MAX_PROTEIN} step={5} onChange={setProtein} />
      <button type="button" className="cta" disabled={busy} onClick={onGo}>Get options</button>
    </div>
  );
}
