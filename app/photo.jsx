'use client';

import { useId, useState } from 'react';
import { readFoodPhoto } from './actions';
import { Icon } from './icons';
import { Grow } from './parts';
import { withProof } from './proof';
import { nice } from './words';

const LONGEST_SIDE = 1000;

/** Makes the photo small on the phone itself. This also drops hidden details like where it was taken. */
async function shrink(file) {
  const picture = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, LONGEST_SIDE / Math.max(picture.width, picture.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  canvas.getContext('2d').drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  return canvas.toDataURL('image/jpeg', 0.8).split(',')[1];
}

export default function Photo({ meal, date, signedIn, practice, onSignIn, onEaten }) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  async function choose(e) {
    const file = e.target.files?.[0];
    e.target.value = ''; // So the same photo can be chosen again.
    if (!file) return;
    setBusy(true);
    setResult(null);
    let answer;
    try {
      const data = await shrink(file);
      const eating = { place: meal.place, items: meal.items.map(({ id: food, servings }) => ({ id: food, servings })) };
      answer = await withProof(() => readFoodPhoto(date, eating, data));
    } catch {
      answer = { say: 'That photo didn’t work. Please try another one.' };
    }
    setBusy(false);
    if (answer.stop === 'signIn') onSignIn(); else setResult(answer);
  }

  const sum = (key) => result.items.reduce((s, i) => s + i[key], 0);
  if (!signedIn) return <button type="button" className="photo-add" onClick={onSignIn}><Icon name="camera" />Eating this? Sign in to add a photo</button>;
  return (
    <div className="photo">
      <input id={id} type="file" accept="image/*" disabled={busy} onChange={choose} />
      <label htmlFor={id} className="photo-add"><Icon name="camera" />{busy ? <span className="shimmer">Looking at your plate</span> : result?.items ? 'Try another photo' : 'Eating this? Add a photo'}</label>
      <div aria-live="polite">
        <Grow>{result && (result.say ? <p className="photo-result">{result.say}</p> : (
          <div className="photo-result">
            <h4>Your plate is about {nice(sum('final'))} cal</h4>
            <ul>{result.items.map((i) => (
              <li key={i.id}><span>{i.name}</span><b>{nice(i.final)}</b><small>{i.seen ? `Listed ${nice(i.published)}, photo ${nice(i.photo)}` : 'We couldn’t see it, so this is the usual number'}</small></li>
            ))}</ul>
            <p>{practice ? 'Practice mode: these photo numbers are made up. ' : ''}Photos are a rough guess, so we mix them with the listed number. We kept the numbers, not the photo.</p>
            <button type="button" className="button" onClick={() => onEaten({ calories: Math.round(sum('final')), protein: Math.round(sum('protein')) })}>I ate this, plan the rest</button>
          </div>
        ))}</Grow>
      </div>
    </div>
  );
}
