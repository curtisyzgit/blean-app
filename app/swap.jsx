'use client';

import { useEffect, useRef, useState } from 'react';
import { GOALS } from '../lib/goals.mjs';
import { Icon } from './icons';
import { amount, nice, signed } from './words';

/** What the whole day adds up to after this swap, and whether it still fits. */
function dayAfter(plan, request) {
  const off = [
    !plan.caloriesOk && `${plan.total.calories > request.calories ? 'over' : 'under'} your calories`, !plan.proteinOk && 'under your protein',
    ...plan.goals.filter((g) => !g.ok).map((g) => `${g.total > g.target ? 'over' : 'under'} your ${GOALS[g.key].label.toLowerCase()}`),
  ].filter(Boolean);
  return { ok: off.length === 0, text: `Day becomes ${[`${nice(plan.total.calories)} cal`, `${nice(plan.total.protein)}g`, ...off].join(', ')}` };
}

export default function SwapSheet({ swap, request, onChoose, onClose }) {
  const dialog = useRef(null);
  const [last, setLast] = useState(null);
  if (swap && swap !== last) setLast(swap); // Keep showing it while the sheet slides away.
  useEffect(() => {
    if (swap && !dialog.current.open) dialog.current.showModal();
    if (!swap) dialog.current.close();
  }, [swap]);
  return (
    <dialog ref={dialog} className="sheet" aria-labelledby="sheet-title" onClose={() => { if (!dialog.current?.open) onClose(); }} onClick={(e) => { if (e.target === dialog.current) onClose(); }}>
      {last && (
        <div className="sheet-in">
          <header>
            <div><h2 id="sheet-title">Instead of {last.item.name}</h2><p>{nice(last.item.calories)} cal, {nice(last.item.protein)}g protein now</p></div>
            <button type="button" className="round" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
          </header>
          <div aria-live="polite">
            {!last.options && !last.error && <p className="sheet-wait"><span className="shimmer">Finding good swaps</span></p>}
            {last.error && <p className="sheet-wait">{last.error}</p>}
            {last.options?.length === 0 && <p className="sheet-wait">There&rsquo;s nothing else like this at the same place.</p>}
          </div>
          <ul>{last.options?.map((o, n) => {
            const after = dayAfter(o.plan, request);
            return (
              <li key={o.item.id} style={{ '--i': n }}>
                <button type="button" onClick={() => onChoose(o)}>
                  <span className="swap-name">{o.item.name}</span><span className="swap-change">{signed(o.change.calories)}{Math.round(o.change.calories) === 0 ? '' : ' cal'}</span>
                  <span className="item-facts">{amount(o.item)}. {nice(o.item.calories)} cal, {nice(o.item.protein)}g protein</span>
                  {o.item.estimate && <span className="item-facts">Listed as {nice(o.item.estimate.listed.calories)} cal, {nice(o.item.estimate.listed.protein)}g</span>}
                  {o.removed.length > 0 && <span className="item-facts">Also takes off {o.removed.join(', ')}</span>}
                  <span className={after.ok ? 'item-why' : 'item-warn'}>{after.text}</span>
                  {o.item.missingAllergens.length > 0 && <span className="item-warn">Ingredients also mention {o.item.missingAllergens.join(', ').toLowerCase()}, which UCLA&rsquo;s allergen list leaves out</span>}
                </button>
              </li>
            );
          })}</ul>
        </div>
      )}
    </dialog>
  );
}
