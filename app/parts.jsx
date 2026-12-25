'use client';

import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { nice } from './words';

/** A few choices in a sunken track, where the white part slides to the one you pick. */
export function Segment({ label, options, value, onPick, className = '' }) {
  const track = useRef(null);
  const [thumb, setThumb] = useState(null);
  useLayoutEffect(() => {
    const place = () => {
      const on = track.current?.querySelector('[aria-checked=true]');
      if (on) setThumb({ transform: `translateX(${on.offsetLeft}px)`, width: on.offsetWidth });
    };
    place();
    const watch = new ResizeObserver(place);
    watch.observe(track.current);
    return () => watch.disconnect();
  }, [value]);
  function keys(e) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const n = (options.findIndex(([v]) => v === value) + step + options.length) % options.length;
    onPick(options[n][0]);
    track.current.querySelectorAll('[role=radio]')[n].focus();
  }
  return (
    <div ref={track} className={`segment ${className}`} role="radiogroup" aria-label={label} onKeyDown={keys}>
      {thumb && <i className="thumb" style={thumb} />}
      {options.map(([v, text]) => (
        <button type="button" role="radio" key={String(v)} aria-checked={value === v} tabIndex={value === v ? 0 : -1} onClick={() => onPick(v)}>{text}</button>
      ))}
    </div>
  );
}

/** Smoothly grows and shrinks to fit whatever is inside. Pass nothing to close it. */
export function Grow({ children, className = '' }) {
  const inner = useRef(null);
  const [tall, setTall] = useState(0);
  const kept = useRef(null);
  const open = Boolean(children);
  if (open) kept.current = children; // Keep showing the old content while it closes.
  useEffect(() => {
    const watch = new ResizeObserver(() => setTall(inner.current?.offsetHeight ?? 0));
    watch.observe(inner.current);
    return () => watch.disconnect();
  }, []);
  return (
    <div className={`grow ${className}`} style={{ height: open ? tall : 0 }} data-open={open || undefined} inert={!open}
      onTransitionEnd={(e) => { if (e.target === e.currentTarget && !open) { kept.current = null; setTall(0); } }}>
      <div ref={inner}>{kept.current}</div>
    </div>
  );
}

function Digit({ character, order, delay }) {
  const [shown, setShown] = useState({ now: character, old: null, turn: 0 });
  if (character !== shown.now) setShown({ now: character, old: shown.now, turn: shown.turn + 1 });
  return (
    <span className="digit" style={{ '--order': order, '--delay': `${shown.turn ? 50 : delay}ms` }}>
      {shown.old !== null && <span key={`old${shown.turn}`} className="digit-out">{shown.old}</span>}
      <span key={shown.turn} className="digit-in">{shown.now}</span>
    </span>
  );
}

/** A number whose digits pop in one by one. When it changes, only the digits that differ move. */
export function Digits({ value, delay = 0, unit = '' }) {
  const text = nice(value);
  return (
    <span className="digits">
      <span className="hidden">{text}{unit}</span>
      <span aria-hidden="true">
        {/* Counted from the right, so 98 and 104 still line up by ones and tens. */}
        {[...text].map((c, i) => <Digit key={text.length - i} character={c} order={i} delay={delay} />)}
        {unit && <small className="digit"><span className="digit-in" style={{ '--order': text.length, '--delay': `${delay}ms` }}>{unit}</span></small>}
      </span>
    </span>
  );
}

/** Words that arrive one after another. */
export function Words({ text, from = 0, step = 55 }) {
  return text.split(' ').map((w, i) => <Fragment key={i}><span className="word-in" style={{ animationDelay: `${from + i * step}ms` }}>{w}</span>{' '}</Fragment>);
}

/** True when someone has asked their device for less movement. */
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Shows each line for a moment, one after another. */
export function useTurns(count, every, on) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!on) { setN(0); return undefined; }
    const timer = setInterval(() => setN((x) => (x + 1) % count), every);
    return () => clearInterval(timer);
  }, [count, every, on]);
  return n % count;
}

/** True while something is on screen, so small loops can rest when nobody can see them. */
export function useOnScreen(ref) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const watch = new IntersectionObserver(([e]) => setOn(e.isIntersecting));
    watch.observe(ref.current);
    return () => watch.disconnect();
  }, [ref]);
  return on;
}

/** True once something has scrolled into view. */
export function useSeen(ref, margin = '0px 0px -18% 0px') {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const watch = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); watch.disconnect(); } }, { rootMargin: margin });
    watch.observe(ref.current);
    return () => watch.disconnect();
  }, [ref, margin]);
  return seen;
}

/**
 * Swaps one piece of text for another with a little blur. id says which one is showing.
 * fit also slides the width, so a button can change its words without jumping.
 */
export function Change({ id, children, className = '', fit }) {
  const [state, setState] = useState({ id, now: children, old: null });
  const box = useRef(null);
  if (id !== state.id) setState({ id, now: children, old: { id: state.id, now: state.now } });
  else if (children !== state.now) setState({ ...state, now: children });
  useLayoutEffect(() => {
    if (!fit) return;
    const wide = Math.ceil(box.current.querySelector('.change-in').getBoundingClientRect().width);
    box.current.style.width = wide ? `${wide}px` : ''; // Inside a closed sheet there's nothing to measure, so let it size itself.
  }, [fit, id]);
  return (
    <span ref={box} className={`change ${className}`} data-fit={fit || undefined}>
      {state.old && <span key={`old-${state.old.id}`} className="change-out" aria-hidden="true" onAnimationEnd={() => setState((s) => ({ ...s, old: null }))}>{state.old.now}</span>}
      <span key={id} className="change-in">{children}</span>
    </span>
  );
}
