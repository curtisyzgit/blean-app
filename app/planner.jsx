'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { nameOptions } from '../lib/names.mjs';
import { PLACE_CHOICES, cleanRequest, eatenByNow, hourAtUCLA } from '../lib/request.mjs';
import { fitToMe, sharePath } from '../lib/share.mjs';
import { SAY, answerQuestion, tagsFor, withoutTag } from '../lib/tags.mjs';
import { askBox, planDay, rememberGoals, saveDay, swapsFor } from './actions';
import Box from './box';
import { FIRST_TIME, GOALS_KEY, NEXT_KEY, onDevice, recall, remember, thisVisit } from './memory';
import Options from './option';
import { Words } from './parts';
import { withProof } from './proof';
import { dayPicture } from './picture';
import Scene from './scene';
import ShareSheet from './share';
import { signIn } from './sign-in';
import Sliders from './sliders';
import Story from './story';
import SwapSheet from './swap';
import { signInProblem } from './words';

const WRONG = { error: 'Something went wrong. Please try again.' };

const pause = (ms) => new Promise((done) => { setTimeout(done, Math.max(0, ms)); });

const everyday = ({ calories, protein, goals, dislikes, diet, meals }) => ({ calories, protein, goals, dislikes, diet, meals });
const withEdits = (settings, { date, ...edits }) => ({ ...settings, ...edits, meals: { ...settings.meals, ...edits.meals } });
/** The foods and servings on screen, without any numbers: the server adds those up itself. */
const onScreen = (plan) => plan.meals.filter((m) => !m.gap).map((m) => ({ slot: m.slot, place: m.place, items: m.items.map(({ id, servings }) => ({ id, servings })) }));

export default function Planner({ headline, dishes, dates, today, restaurants, who, box, signInWith, problem, deleted, day, open }) {
  const [firstHeadline] = useState(headline); // Signing in reloads the page's data, which would pick another one.
  const [usual, setUsual] = useState(() => cleanRequest(who.profile ?? FIRST_TIME)); // everyday goals
  const [edits, setEdits] = useState({}); // what's been changed in the panels but not used yet
  const [date, setDate] = useState(day);
  const [answer, setAnswer] = useState(null); // { plans, notes, request, names, excluded }
  const [shown, setShown] = useState(0);
  const [stage, setStage] = useState('ask'); // 'ask' | 'thinking' | 'options'
  const [busy, setBusy] = useState(false);
  const [asked, setAsked] = useState(false); // whether words were typed, for the lines shown while thinking
  const [message, setMessage] = useState('');
  const [reply, setReply] = useState(null); // { say } | { question } | { support }
  const [swap, setSwap] = useState(null); // { slot, item, options | error }
  const [sharing, setSharing] = useState(null); // the option in the share sheet
  const [saved, setSaved] = useState(null); // which option is on the calendar now
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null); // { text, undo?, link? }
  const [horizon, setHorizon] = useState(0);
  const [sun, setSun] = useState(null);
  const [away, setAway] = useState(false); // scrolled past the options
  const boxHandle = useRef(null);
  const latestSwap = useRef(0);
  const opened = useRef(false);

  const request = answer?.request ?? usual;
  const form = { ...withEdits(everyday(request), edits), date: edits.date ?? date };
  const plan = answer?.plans[shown];
  const signature = plan ? `${date}:${plan.meals.flatMap((m) => m.items.map((i) => `${i.id}x${i.servings}`)).join()}` : null;
  const changed = Object.keys(edits).length > 0;

  const edit = (change) => setEdits((old) => ({ ...old, ...change, ...(change.meals && { meals: { ...old.meals, ...change.meals } }) }));

  /** Runs one request and moves the page along. The wait has a minimum, so the sunrise never looks like a glitch. */
  async function run(work, text = '') {
    const first = !answer;
    const start = performance.now();
    setBusy(true);
    setAsked(Boolean(text));
    setReply(null);
    setToast(null);
    if (first) setStage('thinking');
    if (text) setMessage('');
    boxHandle.current.sent(text);
    const result = await work().catch(() => WRONG);
    await pause((first ? 1500 : 700) - (performance.now() - start));
    if (result.plans) {
      window.scrollTo({ top: 0, behavior: first ? 'instant' : 'smooth' });
      if (first) boxHandle.current.leave();
      setAnswer(result);
      setShown(0);
      setSwap(null);
      setStage('options');
    } else {
      if (first) setStage('ask');
      if (text) setMessage(text); // Give the words back so they can be changed.
      setReply(result.error ? { say: result.error } : result);
    }
    setBusy(false);
    return result;
  }

  /** The request to send, including anything just changed in the panels. */
  function nextRequest() {
    const next = cleanRequest(withEdits(request, edits));
    // Only at the start or on a new day, so it never undoes what they changed since.
    if (!answer || (edits.date && edits.date !== date)) next.done = form.date === today ? eatenByNow(next.meals, hourAtUCLA()) : {};
    if (!changed) return next;
    // Keep cravings, but not a place that no longer matches where you're eating.
    next.places = Object.fromEntries(Object.entries(next.places).filter(([s, p]) => PLACE_CHOICES[p].area === next.meals[s]));
    return { ...next, picks: [], skip: [] };
  }
  /** Once new settings have worked, they become your everyday ones. */
  function keepEdits(next = edits, before = usual) {
    if (!Object.keys(next).length) return;
    const everydayNow = cleanRequest(withEdits(before, next));
    if (next.date) setDate(next.date);
    setEdits({});
    setUsual(everydayNow);
    remember(onDevice, GOALS_KEY, everyday(everydayNow));
    rememberGoals(everydayNow).catch(() => {}); // Does nothing when signed out.
  }

  /** Options without Claude: from the panels, a tag, a question button or a photo. */
  async function plansFor(next) {
    if ((await run(() => planDay(form.date, next))).plans) keepEdits();
  }
  async function ask({ text, request: wanted, date: day, edits: used }) {
    const result = await run(() => withProof(() => askBox(day, wanted, text)), text);
    if (result.plans) keepEdits(used);
    else if (result.stop === 'signIn') goSignIn({ do: 'ask', text, request: wanted, date: day, edits: used });
  }

  /** Straight to Google, then carry on by itself. On this computer the sign-in is pretend and instant. */
  async function goSignIn(next) {
    remember(thisVisit, NEXT_KEY, next);
    try {
      if (!(await signIn(signInWith))) return;
      remember(thisVisit, NEXT_KEY, null);
      if (next.do === 'ask') await ask(next);
      if (next.do === 'save') await keep();
    } catch {
      setBusy(false);
      setStage(answer ? 'options' : 'ask');
      setReply({ say: signInProblem({ error: 'failed' }) });
    }
  }

  function send() {
    const text = message.trim();
    if (!text) { plansFor(nextRequest()); return; }
    if (box === 'off') { setReply({ say: SAY.notReady }); return; }
    const next = { do: 'ask', text, request: nextRequest(), date: form.date, edits };
    if (who.signedIn || signInWith === 'practice') { if (who.signedIn) ask(next); else goSignIn(next); return; }
    // No popup in between: the sun starts to rise and Google opens.
    setBusy(true);
    setAsked(true);
    if (!answer) setStage('thinking');
    goSignIn(next);
  }

  /** From the sliders further down: back up to the box first, so nobody misses the sunrise. */
  async function keep(option = plan, from = { date, request, signature }) {
    setSaving(true);
    const result = await saveDay(from.date, from.request, onScreen(option)).catch(() => WRONG);
    setSaving(false);
    if (result.saved) {
      setSaved(from.signature);
      setToast({ text: 'Saved to your calendar', link: ['/calendar', 'See it'] });
    } else if (result.stop !== 'signIn') setReply({ say: result.error });
    return result;
  }
  async function save() {
    if (saved === signature) return;
    if (!who.signedIn || (await keep()).stop === 'signIn') goSignIn({ do: 'save', date, answer, shown });
  }

  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    const mine = who.profile ? null : recall(onDevice, GOALS_KEY);
    const goals = mine?.calories ? cleanRequest({ ...FIRST_TIME, ...mine }) : usual;
    setUsual(goals);
    if (deleted) setToast({ text: 'Your account and everything saved with it are gone' });
    if (window.location.search) window.history.replaceState(null, '', '/');
    const next = recall(thisVisit, NEXT_KEY);
    remember(thisVisit, NEXT_KEY, null);
    if (problem || (next && next.do !== 'fit' && !who.signedIn)) setReply({ say: signInProblem(problem ?? { error: 'stopped' }) });
    // Back from Google: pick up right where they left off.
    if (next?.answer?.plans?.[next.shown]) {
      const mark = `back:${next.date}`;
      setAnswer(next.answer);
      setShown(next.shown);
      setDate(next.date);
      setStage('options');
      if (next.do === 'save' && who.signedIn) keep(next.answer.plans[next.shown], { date: next.date, request: next.answer.request, signature: mark });
    } else if (next?.do === 'fit') {
      // From a friend's link: the same places and dishes, for this person's own goal.
      const wanted = fitToMe({ ...goals, ...next.goals }, next.meals);
      if (next.date === today) wanted.done = eatenByNow(wanted.meals, hourAtUCLA());
      setDate(next.date);
      run(() => planDay(next.date, wanted)).then((result) => { if (result.plans) keepEdits(next.goals, goals); });
    } else if (next?.do === 'ask') {
      if (who.signedIn) ask(next);
      else { setMessage(next.text); setEdits(next.edits ?? {}); }
    }
  }, []); // Only when the page opens.
  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 7000);
    return () => clearTimeout(timer);
  }, [toast]);

  async function openSwap(slot, item) {
    const id = ++latestSwap.current;
    setSwap({ slot, item });
    const result = await swapsFor(date, answer.request, onScreen(plan), slot, item.id).catch(() => WRONG);
    // Ignore a slow answer if the sheet was closed or another food was tapped.
    if (latestSwap.current === id) setSwap({ slot, item, ...result });
  }
  const closeSwap = useCallback(() => { latestSwap.current++; setSwap(null); }, []);
  function choose(option) {
    const before = answer.plans;
    const after = before.map((p, i) => (i === shown ? option.plan : p));
    const names = nameOptions(after, request, before.map((p) => p.name));
    setAnswer({ ...answer, plans: after.map((p, i) => ({ ...p, name: names[i] })) });
    setToast({ text: `${option.item.name} is in`, undo: () => { setAnswer((a) => ({ ...a, plans: before })); setToast(null); } });
    closeSwap();
  }
  // Back to the first screen. The options get their own step in the browser's history, so the
  // Back button, the Bruin Lean logo and "Start over" all lead here.
  function startOver() {
    if (window.history.state?.blean === 'options') window.history.back(); // The step below runs reset().
    else reset();
  }
  function reset() {
    window.scrollTo({ top: 0, behavior: 'instant' });
    boxHandle.current.leave();
    setAnswer(null);
    setEdits({});
    setReply(null);
    setMessage('');
    setToast(null);
    setAway(false);
    setStage('ask');
  }
  const clearReply = useCallback(() => setReply(null), []);

  const docked = stage === 'options' && Boolean(answer);
  useEffect(() => {
    if (docked && window.history.state?.blean !== 'options') window.history.pushState({ ...window.history.state, blean: 'options' }, '', window.location.href);
  }, [docked]);
  const resetRef = useRef(reset);
  resetRef.current = reset;
  useEffect(() => {
    const back = (e) => { if (e.state?.blean !== 'options') resetRef.current(); };
    const home = () => startOverRef.current();
    addEventListener('popstate', back);
    addEventListener('blean:home', home);
    return () => { removeEventListener('popstate', back); removeEventListener('blean:home', home); };
  }, []);
  const startOverRef = useRef(startOver);
  startOverRef.current = startOver;
  const mode = busy ? 'busy' : !docked ? 'get' : message.trim() || changed ? 'update' : !signInWith ? 'none' : saving ? 'saving' : saved === signature ? 'saved' : 'save';
  const again = (change) => plansFor({ ...nextRequest(), picks: [], skip: [], ...change });
  const photo = box !== 'off' && date === today && {
    date, signedIn: who.signedIn, practice: box === 'practice',
    onSignIn: () => goSignIn({ do: 'show', date, answer, shown }),
    onEaten: (slot, ate) => again({ done: { ...request.done, [slot]: ate } }),
  };

  return (
    <>
    <section className="stage" data-stage={docked ? 'options' : stage} data-busy={(busy && docked) || undefined} style={{ '--sum': `${horizon}px` }} aria-label="Plan a day">
      <Scene stage={stage} horizon={horizon} x={sun} busy={busy} />
      {docked && (
        <Options answer={answer} shown={shown} setShown={setShown} request={request} tags={tagsFor(request, usual, answer.names)} date={date} today={today} busy={busy} photo={photo}
          onHorizon={setHorizon} onSun={setSun} onAway={setAway} onSwap={openSwap} onStartOver={startOver}
          onShare={() => setSharing({ date, plan })}
          onRemoveTag={(key) => plansFor(withoutTag(nextRequest(), key, usual))}
          onOthers={() => again({ skip: [...answer.plans.flatMap((p) => p.meals.flatMap((m) => m.items.map((i) => i.id))), ...request.skip].slice(0, 60) })} />
      )}
      <div className="middle">
        <h1 inert={docked}><Words text={firstHeadline} from={100} /></h1>
        <Box handle={boxHandle} typing={box !== 'off'} docked={docked} away={away} mode={mode} message={message} setMessage={setMessage} onSend={send} onSave={save} asked={asked}
          reply={reply} clearReply={clearReply} onAnswer={(question, n) => plansFor(answerQuestion(nextRequest(), question, n))}
          form={form} edit={edit} dates={dates} today={today} restaurants={restaurants} open={open} />
      </div>
      <Sliders form={form} edit={edit} off={stage !== 'ask'} />
      <div className="toasts" role="status" data-high={(docked && !away) || undefined}>
        {toast && (
          <div className="toast" key={toast.text}><span>{toast.text}</span>
            {toast.undo && <button type="button" onClick={toast.undo}>Undo</button>}
            {toast.link && <Link href={toast.link[0]}>{toast.link[1]}</Link>}
          </div>
        )}
      </div>
      <ShareSheet what={sharing} title="Share this day" draw={({ date: d, plan: p }) => dayPicture(d, p)} link={({ date: d, plan: p }) => sharePath(d, p)} file={sharing && `bruin-lean-${sharing.date}`} onClose={() => setSharing(null)} />
      <SwapSheet swap={swap} request={request} onChoose={choose} onClose={closeSwap} />
    </section>
    <Story dishes={dishes} typing={box !== 'off'} calendar={Boolean(signInWith)} />
    </>
  );
}
