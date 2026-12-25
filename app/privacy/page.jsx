import Link from 'next/link';
import { accountsOn, typingOn } from '../../lib/ready.mjs';
import { LIMITS } from '../../lib/settings.mjs';

export const metadata = { title: 'Privacy', description: 'What Bruin Lean keeps and what it doesn’t.' };

export default function Privacy() {
  const accounts = accountsOn(); // Only describe what's switched on.
  const typing = typingOn();
  return (
    <div className="page narrow words">
      <header><div><h1>Privacy</h1><p className="lead">We keep as little as we can{accounts && ', and you can delete it any time'}.</p></div>
        <picture><source srcSet="/art/bear-cub.avif" type="image/avif" /><img src="/art/bear-cub.webp" alt="" width="900" height="890" /></picture></header>
      {accounts && <h2>If you don&rsquo;t sign in</h2>}
      {!accounts && <h2>Your goals</h2>}
      <p>Your goals stay on your own device. We don&rsquo;t use ads or trackers.</p>
      {accounts && <><h2>If you sign in</h2>
        <p>We keep your name, email and profile picture link from Google, your usual goals and dislikes, and the days you save to your calendar. We never see your password.</p></>}
      {typing && <><h2>What you type in the box</h2>
        <p>Your message and that day&rsquo;s menu are sent to Claude, made by Anthropic, to work out your options. We don&rsquo;t send your name or email, and we don&rsquo;t save your message. Anthropic may keep it for a limited time under its own rules, so don&rsquo;t type anything private.</p>
        <h2>Food photos</h2>
        <p>Your phone shrinks the photo and removes hidden details like location. It&rsquo;s sent to Claude to estimate calories, and we never save it. We keep only the numbers. When photos from at least five people agree that a dish is listed wrong, everyone gets a better number. Nobody can see which photos were yours.</p>
        <h2>Daily limits</h2>
        <p>To count your {LIMITS.perPerson} a day, we use a scrambled code instead of your email. It stays for up to 62 days, even if you delete your account, so nobody can reset their limit that way.</p></>}
      <h2>When you share</h2>
      <p>A link holds only the date, places, foods and servings, never your name or your goals. Anyone who has the link can open it. Photos of your day{accounts && ' or month'} are made on your own device, and we never get a copy.</p>
      <h2>Who helps run this</h2>
      <p>{accounts ? `Google handles sign-in, Vercel runs the site${typing ? ', Neon stores the database and Anthropic runs Claude' : ' and Neon stores the database'}.` : 'Vercel runs the site.'} We don&rsquo;t sell your information or share it with anyone else.</p>
      {accounts && <><h2>Deleting it all</h2>
        <p>Go to <Link className="link" href="/calendar#account">Your account</Link>, under your calendar, and choose Delete my account. Your name, email, goals, saved days and photo numbers are erased right away.</p></>}
    </div>
  );
}
