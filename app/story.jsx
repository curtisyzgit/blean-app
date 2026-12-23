'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Fruit } from './fruit';
import { Icon, More } from './icons';
import { TOPICS } from './numbers/topics';
import { Digits, calm, useOnScreen, useSeen, useTurns } from './parts';
import { nice } from './words';

// The words in this file are placeholders for now. Change any of them freely.
const MISSION = ['Eating', 'well', '@orange-whole', 'at', 'UCLA', 'shouldn’t', 'take', 'a', 'spreadsheet.', 'Say', 'what', 'you', 'feel', 'like,', '@cherries', 'and', 'get', 'a', 'full', 'day', 'of', 'real', 'dining', 'hall', 'food', '@avocado', 'that', 'hits', 'your', 'calories', 'and', 'protein.'];
const SAID = [
  ['Spicy lunch, light dinner', ['Spicy at lunch', 'Light dinner']],
  ['Craving noodles, no breakfast', ['Pasta or noodles', 'No breakfast']],
  ['Big dinner, no mushrooms', ['No mushrooms', 'Big dinner']],
];

function Mission() {
  const box = useRef(null);
  const seen = useSeen(box, '0px 0px -22% 0px');
  return (
    <p className="mission" ref={box} data-seen={seen || undefined}>
      {MISSION.map((w, i) => (w[0] === '@'
        ? <img key={w} className="word-in" style={{ animationDelay: `${i * 38}ms` }} src={`/art/${w.slice(1)}-small.webp`} alt="" loading="lazy" />
        : <span key={i}><span className="word-in" style={{ animationDelay: `${i * 38}ms` }}>{w}</span>{' '}</span>))}
    </p>
  );
}

/** Types a sentence, sends it, and shows the tags it turns into. The same thing the real box does. */
function SayIt() {
  const box = useRef(null);
  const on = useOnScreen(box);
  const [at, setAt] = useState({ n: 0, step: 'type', letters: 0 });
  const [text, tags] = SAID[at.n];
  useEffect(() => {
    if (!on) return undefined;
    if (calm()) { setAt((a) => (a.still ? a : { ...a, step: 'tags', letters: SAID[a.n][0].length, still: true })); return undefined; }
    const next = at.step === 'type' ? (at.letters < text.length ? [{ letters: at.letters + 1 }, at.letters ? 46 : 700] : [{ step: 'send' }, 520])
      : at.step === 'send' ? [{ step: 'tags' }, 420] : [{ n: (at.n + 1) % SAID.length, step: 'type', letters: 0 }, 2800];
    const timer = setTimeout(() => setAt((a) => ({ ...a, ...next[0] })), next[1]);
    return () => clearTimeout(timer);
  }, [at, on, text]);
  return (
    <div className="orbit" ref={box} aria-hidden="true">
      <div className="disc"><img className="disc-sun" src="/art/orange-560.webp" alt="" width="560" height="562" loading="lazy" /></div>
      <div className="mini" data-step={at.still ? 'still' : at.step}>
        <p><span>{text.slice(0, at.letters)}</span>{at.step === 'type' && <i />}</p>
        <b><Icon name="check" size={14} /></b>
      </div>
      <ul className="mini-tags" key={at.n}>{at.step === 'tags' && tags.map((t, i) => <li key={t} style={{ '--i': i }}>{t}</li>)}</ul>
    </div>
  );
}

/** Real dishes from the menu, rolling past like a dial. */
function Dial({ dishes }) {
  const box = useRef(null);
  const on = useOnScreen(box);
  const n = useTurns(dishes.length, 2100, on);
  return (
    <div className="orbit" ref={box} aria-hidden="true">
      <div className="disc" />
      {dishes.length > 0 && <i className="dial-pick" />}
      <ul className="dial" data-turn={n % 2}>{dishes.map((d, k) => {
        const off = ((k - n + dishes.length + Math.floor(dishes.length / 2)) % dishes.length) - Math.floor(dishes.length / 2);
        return <li key={`${d.name}-${k}`} data-off={Math.min(3, Math.abs(off))} style={{ '--off': off }}><b>{d.name}</b><span>{d.place}, {nice(d.calories)} cal</span></li>;
      })}</ul>
    </div>
  );
}

/** One of the calendar's days, grown big. */
function GoodDay() {
  const box = useRef(null);
  const seen = useSeen(box);
  return (
    <div className="orbit" ref={box} data-seen={seen || undefined} aria-hidden="true">
      <div className="disc disc-day"><i />{seen && <p><Digits value={2786} delay={700} /><span>of 2,800 calories</span></p>}</div>
      <div className="week">{[0.9, 1, 0.78, 0.96, 1, 0, 0].map((f, i) => <span className="orb" key={i} style={{ '--fill': f, '--i': 30 + i * 5 }}>{f > 0 && <i />}</span>)}</div>
    </div>
  );
}

function Pick({ topic, i }) {
  return (
    <Link href={`/numbers/${topic.key}`} style={{ '--i': i, '--bend': (i - 2.5) ** 2 }}>
      <span className="pick-art" data-wide={topic.art.wide}><Fruit topic={topic} sizes="180px" /></span>
      <More>{topic.tiny ?? topic.title}</More>
    </Link>
  );
}

export default function Story({ dishes }) {
  const how = useRef(null);
  const row = useRef(null);
  const seenHow = useSeen(how, '0px 0px -12% 0px');
  const seenRow = useSeen(row, '0px 0px -12% 0px');
  return (
    <section className="story" id="story" aria-label="What Bruin Lean is for">
      <Mission />
      <div className="how" ref={how} data-seen={seenHow || undefined}>
        <article style={{ '--i': 0 }}><SayIt /><h2>Say it your way</h2><p>Cravings, a late class, something you already ate. One sentence is plenty.</p></article>
        <article style={{ '--i': 1 }}><Dial dishes={dishes.length < 5 ? Array(5).fill(dishes).flat().slice(0, 9) : dishes} /><h2>Built from today&rsquo;s menu</h2><p>Only food that&rsquo;s being served that day, with the numbers each place publishes.</p></article>
        <article style={{ '--i': 2 }}><GoodDay /><h2>Keep the good days</h2><p>Save a day and it lands on your calendar, so you can see how you&rsquo;re doing.</p></article>
      </div>
      <div className="picks" ref={row} data-seen={seenRow || undefined}>
        <h2>Not sure what to aim for?</h2>
        <p className="lead">Pick one. Each is a short guide to a single number.</p>
        <nav aria-label="Know your numbers">{TOPICS.map((t, i) => <Pick key={t.key} topic={t} i={i} />)}</nav>
      </div>
    </section>
  );
}
