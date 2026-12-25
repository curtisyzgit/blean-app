'use client';

import { useState } from 'react';
import { MAX_CALORIES, MAX_PROTEIN, MIN_CALORIES, MIN_PROTEIN } from '../lib/request.mjs';
import { Digits } from './parts';
import { nice } from './words';

/** The most protein we can plan for: 60% of the calories, at 4 calories a gram. */
const mostProtein = (calories) => Math.min(MAX_PROTEIN, Math.floor((calories * 0.6) / 4 / 5) * 5);

/** An ordinary browser slider, with the orange rolling along where its handle would be. */
function Slider({ label, unit = '', value, least, most, step, onChange }) {
  const [moved, setMoved] = useState(false);
  return (
    <div className="slider" data-moved={moved || undefined} style={{ '--at': ((value - least) / (most - least)).toFixed(4) }}>
      <span className="mono" aria-hidden="true">{label}</span>
      <div className="slide">
        <i className="slide-track"><i /></i>
        <span className="slide-orange"><img src="/art/orange-small.webp" alt="" width="34" height="34" draggable="false" /></span>
        <input type="range" aria-label={label} aria-valuetext={unit ? `${nice(value)} grams` : `${nice(value)} calories`} min={least} max={most} step={step} value={value} onChange={(e) => { setMoved(true); onChange(Number(e.target.value)); }} />
      </div>
      <span aria-hidden="true"><Digits value={value} unit={unit} delay={1500} /></span>
    </div>
  );
}

/** Your goal for the day, resting on the horizon under the box. These are the same numbers as Goal in the box. */
export default function Sliders({ form, edit, off }) {
  function setCalories(calories) {
    const most = mostProtein(calories);
    edit({ calories, ...(form.protein > most && { protein: most }) });
  }
  const setProtein = (protein) => edit({ protein: Math.min(protein, mostProtein(form.calories)) });
  return (
    <div className="goal" role="group" aria-label="Your goal" inert={off}>
      <Slider label="Calories" value={form.calories} least={MIN_CALORIES} most={MAX_CALORIES} step={50} onChange={setCalories} />
      <Slider label="Protein" unit="g" value={form.protein} least={MIN_PROTEIN} most={MAX_PROTEIN} step={5} onChange={setProtein} />
    </div>
  );
}
