import Link from 'next/link';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { daysIn } from '../../lib/days.mjs';
import { savedDates } from '../../lib/foods.mjs';
import { today as todayInLA } from '../../lib/limits.mjs';
import { signInWith } from '../../lib/person.mjs';
import { myPhotoNumbers } from '../../lib/photos.mjs';
import { accountsOn, typingOn } from '../../lib/ready.mjs';
import { LIMITS } from '../../lib/settings.mjs';
import { deleteAccount, leave, removePhoto } from '../actions';
import { SignInButton } from '../sign-in';
import { whoIsHere } from '../who';
import { dateText, nice, signInProblem } from '../words';
import Calendar, { Sample } from './calendar';

export const metadata = { title: 'Calendar' };

function Welcome({ today, problem }) {
  return (
    <div className="cal cal-welcome">
      <section>
        <h1>Every day you save lands here</h1>
        <p className="lead">See what you ate, and how your calories and protein added up. It starts with your UCLA account.</p>
        {problem && <p className="alert" role="alert">{problem}</p>}
        <SignInButton way={signInWith()} back="/calendar" />
        <p className="note">{typingOn() && `Signing in also gives you ${LIMITS.perPerson} messages and food photos a day. `}<Link className="link" href="/privacy">What we keep</Link></p>
      </section>
      <Sample month={today.slice(0, 7)} />
    </div>
  );
}

export default async function CalendarPage({ searchParams }) {
  await connection();
  if (!accountsOn()) redirect('/'); // Nothing to show until people can sign in.
  const today = todayInLA();
  const [who, search, dates] = await Promise.all([whoIsHere(), searchParams, savedDates()]);
  if (!who.signedIn) return <Welcome today={today} problem={signInProblem({ error: search.error, error_description: search.error_description })} />;
  const [days, photos] = await Promise.all([daysIn(who.id, today.slice(0, 7)), myPhotoNumbers(who.id)]);
  return (
    <>
      <Calendar today={today} start={days} canPlan={dates.filter((d) => d >= today)} />
      <section className="account" id="account">
        <h2>Your account</h2>
        <dl>
          <div><dt>Signed in as</dt><dd>{who.email}</dd></div>
          {typingOn() && <div><dt>Left today</dt><dd>{who.left} of {LIMITS.perPerson} messages and photos</dd></div>}
          <div><dt>Usual goal</dt><dd>{who.profile ? `${nice(who.profile.calories)} calories, ${nice(who.profile.protein)}g protein` : 'Not set yet'} <Link className="link" href="/?open=goal">{who.profile ? 'Change' : 'Set it'}</Link></dd></div>
          <div><dt>Food photos</dt><dd>
            {photos.length === 0 ? !typingOn() ? 'None yet.' : 'None yet. After you get options, tap “Eating this? Add a photo” on a meal.' : (
              <><p>Only the numbers. We never keep the photos.</p>
                <ul>{photos.map((p) => (
                  <li key={p.id}><span>{p.name}<small>{dateText(String(p.day), { month: 'short', day: 'numeric' })}. Listed {nice(p.published)}, photo {nice(p.photo)}, counted {nice(p.final)} cal</small></span>
                    <form action={removePhoto.bind(null, p.id)}><button className="link" aria-label={`Remove ${p.name}`}>Remove</button></form></li>
                ))}</ul></>
            )}
          </dd></div>
        </dl>
        <div className="account-end">
          <form action={leave}><button className="button">Sign out</button></form>
          <details><summary>Delete my account</summary>
            <p>This erases your name, email, goals, saved days and photo numbers right away. It can&rsquo;t be undone.</p>
            <form action={deleteAccount}><button className="button danger">Delete everything</button></form>
          </details>
        </div>
      </section>
    </>
  );
}
