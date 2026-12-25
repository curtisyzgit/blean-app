'use client';

import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { QUESTIONS } from '../lib/tags.mjs';
import { MAX_MESSAGE } from '../lib/words-limit.mjs';
import { Icon, IconSwap } from './icons';
import { PANELS } from './panels';
import { Change, Grow, calm, useTurns } from './parts';
import { dayName } from './words';

const EXAMPLES = ['Spicy lunch, then something light after the gym', 'Craving noodles, and I’m skipping breakfast', 'I already had a bagel, about 350 calories', 'Big dinner tonight. I have practice until six', 'Vegetarian day with something sweet at the end', 'Quick lunch between classes at Ackerman'];
const FOLLOW_UPS = ['Lighter lunch', 'Add dessert', 'More protein', 'Spicy dinner'];
const STEPS = ['Reading today’s menus', 'Matching what you asked for', 'Balancing the numbers'];

function Examples({ list, turning }) {
  const n = useTurns(list.length, 3800, turning);
  return <Change id={`${list.length}-${n}`} className="example">{list[n]}</Change>;
}

function Thinking({ asked }) {
  const steps = asked ? STEPS : [STEPS[0], STEPS[2]];
  const n = useTurns(steps.length + 1, 1500, true);
  const text = steps[Math.min(n, steps.length - 1)];
  return <div className="thinking" role="status"><Change id={text}><span className="shimmer">{text}</span></Change></div>;
}

/** Your words float down and fade once they're sent, each with its own soft shadow. */
function Dissolve({ text }) {
  const words = text.split(/(\s+)/).filter(Boolean);
  const gap = Math.min(40, 440 / Math.max(1, words.length / 2));
  let n = 0;
  return <div className="dissolve" aria-hidden="true">{words.map((w, i) => (/\s/.test(w) ? w : (
    <span key={i} style={{ '--wait': `${Math.round(n++ * gap)}ms` }}><i />{<b>{w}</b>}</span>
  )))}</div>;
}

function Support() {
  return (
    <div className="reply" role="status">
      <p><strong>That sounds hard, and you don&rsquo;t have to sort it out alone.</strong> This box isn&rsquo;t the right help for that, but these people are:</p>
      <ul>
        <li><a className="link" href="tel:+13108250768">Call UCLA CAPS: (310) 825-0768</a>, any time, day or night.</li>
        <li><a className="link" href="https://dining.ucla.edu/about-us/nutrition-education/services-programs/ask-the-dietitian/" target="_blank" rel="noreferrer">Ask UCLA&rsquo;s dietitian</a> about eating in a way that works for you.</li>
        <li>In an emergency, call 911. You can also call or text 988.</li>
      </ul>
    </div>
  );
}

/**
 * The one box for everything. Big in the middle at first, then it settles at the bottom.
 * mode: what the main button does now: 'get' | 'busy' | 'update' | 'save' | 'saving' | 'saved', or 'none' to hide it.
 * typing: false until sign-in and Claude are set up. Then there's nothing to type in, only the settings.
 */
// The Goal tab shows the goal itself, so it's visible without opening anything.
const goalLine = (form) => `${Number(form.calories).toLocaleString('en-US')} cal · ${form.protein}g`;

export default function Box({ handle, typing, docked, away, mode, message, setMessage, onSend, onSave, onAnswer, reply, clearReply, form, edit, dates, today, restaurants, asked, open = null }) {
  const [tab, setTab] = useState(open);
  const [focused, setFocused] = useState(false);
  const [gone, setGone] = useState(null);
  const box = useRef(null);
  const field = useRef(null);
  const before = useRef(null);
  const busy = mode === 'busy';

  useImperativeHandle(handle, () => ({
    /** Remembers where the box is, so it can glide from there after it moves. */
    leave() { before.current = box.current.getBoundingClientRect(); },
    /** Puts the panel away and, if there were words, lets them dissolve. */
    sent(text) { setTab(null); if (text) setGone({ text, at: Date.now() }); field.current?.blur(); },
    focus: () => field.current?.focus(),
  }));
  useLayoutEffect(() => {
    const was = before.current;
    before.current = null;
    if (!was || calm()) return;
    const now = box.current.getBoundingClientRect();
    const move = docked ? was.bottom - now.bottom : was.top - now.top;
    box.current.animate([
      { width: `${was.width}px`, height: `${was.height}px`, transform: `translateY(${move}px)` },
      { width: `${now.width}px`, height: `${now.height}px`, transform: 'none' },
    ], { duration: 720, easing: 'cubic-bezier(.22, 1, .36, 1)' });
    for (const part of box.current.children) part.animate([{ opacity: 0, filter: 'blur(4px)' }, { opacity: 0, filter: 'blur(4px)', offset: 0.35 }, { opacity: 1, filter: 'blur(0)' }], { duration: 620, easing: 'ease-out' });
  }, [docked]);
  useLayoutEffect(() => {
    if (!field.current) return;
    field.current.style.height = 'auto';
    field.current.style.height = `${field.current.scrollHeight}px`;
  }, [message, docked]);
  useEffect(() => {
    if (!gone) return undefined;
    const timer = setTimeout(() => setGone(null), 1100);
    return () => clearTimeout(timer);
  }, [gone]);
  useEffect(() => { if (reply) setTab(null); }, [reply]);
  useEffect(() => {
    // The panel floats above the options, so tapping anywhere else puts it away.
    if (!docked || !(tab || reply)) return undefined;
    const close = (e) => { if (!box.current.contains(e.target)) { setTab(null); clearReply(); } };
    addEventListener('pointerdown', close);
    return () => removeEventListener('pointerdown', close);
  }, [docked, tab, reply, clearReply]);

  function send(e) {
    e.preventDefault();
    if (busy || mode === 'saving') return;
    if (mode === 'save' || mode === 'saved') onSave(); else onSend();
  }
  const pick = (name) => { clearReply(); setTab(tab === name ? null : name); };
  const Panel = tab && PANELS[tab][1];
  const tabs = (
    <div className="tabs">{Object.entries(PANELS).map(([name, [label]]) => (
      <button type="button" className="tab" key={name} aria-expanded={tab === name} disabled={busy} onClick={() => pick(name)}><Icon name={name} />{name === 'day' ? dayName(form.date, today) : name === 'goal' ? goalLine(form) : label}</button>
    ))}</div>
  );
  const more = reply || tab ? (
    <div className="box-panel">
      {docked && !reply && tabs}
      <div key={reply ? 'reply' : tab} className="panel" id="box-panel">
        {reply?.say && <div className="reply" role="status"><p>{reply.say}</p></div>}
        {reply?.support && <Support />}
        {reply?.question && (
          <div className="reply" role="status">
            <p className="reply-ask">{QUESTIONS[reply.question].ask}</p>
            <div className="chips">{QUESTIONS[reply.question].answers.map(([text], i) => <button type="button" className="chip" key={text} disabled={busy} onClick={() => onAnswer(reply.question, i)}>{text}</button>)}</div>
          </div>
        )}
        {!reply && Panel && <Panel form={form} edit={edit} dates={dates} today={today} restaurants={restaurants} />}
      </div>
    </div>
  ) : null;
  const label = { get: 'Get options', busy: 'One moment', update: 'Update', save: 'Save this day', saving: 'Saving', saved: 'Saved' }[mode];
  const main = mode !== 'none' && (
    <button className="cta" disabled={busy || mode === 'saving'} data-mode={mode}>
      {docked && ['save', 'saving', 'saved'].includes(mode) && <IconSwap names={['save', 'check']} show={mode === 'saved' ? 'check' : 'save'} />}
      <Change id={label} fit>{label}</Change>
    </button>
  );
  const toggle = () => (tab || reply ? (setTab(null), clearReply()) : setTab('goal'));
  const tune = <IconSwap names={['tune', 'close']} show={tab || reply ? 'close' : 'tune'} />;
  const empty = !message && !gone && !busy;

  return (
    <form ref={box} className="box" data-docked={docked || undefined} data-away={away || undefined} data-plain={!typing || undefined} onSubmit={send} aria-label="Plan your day">
      {docked && <Grow>{more}</Grow>}
      {(typing || docked) && <div className="box-line">
        {docked && typing && <button type="button" className="round tune" aria-expanded={Boolean(tab)} aria-label="Goal, meals, diet and day" disabled={busy} onClick={toggle}>{tune}</button>}
        {!typing && !busy && <button type="button" className="box-change" aria-expanded={Boolean(tab)} onClick={toggle}>{tune}Change your day</button>}
        {!typing && busy && <div className="box-field"><Thinking /></div>}
        {typing && <div className="box-field" data-focused={focused || undefined}>
          {empty && <div className="ghost" aria-hidden="true">{docked ? <Examples key="after" list={FOLLOW_UPS} turning={!focused} /> : <Examples key="first" list={EXAMPLES} turning={!focused} />}</div>}
          <textarea ref={field} rows={docked ? 1 : 2} maxLength={MAX_MESSAGE} value={message} readOnly={busy} enterKeyHint="go" onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} onChange={(e) => setMessage(e.target.value)}
            aria-label={docked ? 'Change anything about these options' : 'Say anything about what you want to eat'}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (message.trim() || !docked) box.current.requestSubmit(); } }} />
          {gone && <Dissolve key={gone.at} text={gone.text} />}
          {busy && <Thinking asked={asked} />}
        </div>}
        {docked && main}
      </div>}
      {!docked && <div className="box-row">{tabs}{main}</div>}
      {!docked && <Grow>{more}</Grow>}
    </form>
  );
}
