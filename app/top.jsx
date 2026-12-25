'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { leave } from './actions';
import { Icon, Logo } from './icons';
import { SignInButton } from './sign-in';

const PAGES = [['/', 'Plan a day', 'orange-whole'], ['/calendar', 'Calendar', 'pear'], ['/numbers', 'Know your numbers', 'cherries'], ['/foods', 'Foods', 'avocado']];
const startsBlue = (path) => path === '/' || path.startsWith('/numbers/') || path.startsWith('/d/');
// Already on the home page, a link to it would do nothing, so ask the planner to go back to the first screen.
const goHome = (path) => (e) => {
  if (path !== '/') return;
  e.preventDefault();
  dispatchEvent(new Event('blean:home'));
};

/**
 * solid is true once the page has moved, so the bar needs its own background. Before that, tone is
 * 'sky' while something blue is behind it. reading is true while scrolling down.
 */
function useScroll(path) {
  const [tone, setTone] = useState(startsBlue(path) ? 'sky' : 'page');
  const [solid, setSolid] = useState(false);
  const [reading, setReading] = useState(false);
  useEffect(() => {
    let frame = 0;
    let last = scrollY;
    setReading(false);
    const look = () => {
      frame = 0;
      const blue = [...document.querySelectorAll('[data-sky]')].some((el) => { const r = el.getBoundingClientRect(); return r.top <= 40 && r.bottom >= 40; });
      const moved = scrollY > 12;
      setSolid(moved);
      setTone(blue && !moved ? 'sky' : 'page');
      if (Math.abs(scrollY - last) > 8 || scrollY < 90) { setReading(scrollY > last && scrollY > 90); last = scrollY; }
    };
    const soon = () => { frame ||= requestAnimationFrame(look); };
    soon();
    const later = setTimeout(soon, 700); // Once the horizon has settled.
    addEventListener('scroll', soon, { passive: true });
    addEventListener('resize', soon);
    return () => { cancelAnimationFrame(frame); clearTimeout(later); removeEventListener('scroll', soon); removeEventListener('resize', soon); };
  }, [path]);
  return { tone, solid, reading };
}

/** A plus that drips open into a menu. The liquid effect is only on while it moves. */
function Menu({ who, signInWith, path, calendar, practice }) {
  const [open, setOpen] = useState(false);
  const [moving, setMoving] = useState(false);
  const [tall, setTall] = useState(0);
  const box = useRef(null);
  const list = useRef(null);
  const timer = useRef(0);

  function turn(next) {
    if (next === open) return;
    setTall(list.current.offsetHeight);
    setMoving(true);
    setOpen(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMoving(false), 760);
  }
  const close = useRef(null);
  close.current = () => turn(false);
  useEffect(() => close.current(), [path]);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (!box.current.contains(e.target)) close.current(); };
    const escape = (e) => { if (e.key === 'Escape') { close.current(); box.current.querySelector('.plus').focus(); } };
    addEventListener('pointerdown', away);
    addEventListener('keydown', escape);
    return () => { removeEventListener('pointerdown', away); removeEventListener('keydown', escape); };
  }, [open]);

  return (
    <div className="menu" ref={box} data-open={open || undefined} data-moving={moving || undefined} style={{ '--tall': `${tall}px` }}>
      <i className="shade" aria-hidden="true" />
      <div className="goo" aria-hidden="true"><i className="drop" /><i className="dot" /></div>
      <button type="button" className="plus" aria-expanded={open} aria-controls="menu" aria-label={open ? 'Close menu' : 'Menu'} onClick={() => turn(!open)}><Icon name="more" size={20} /></button>
      <div className="menu-list" id="menu" ref={list} inert={!open}>
        <nav aria-label="Main">
          {PAGES.filter(([href]) => calendar || href !== '/calendar').map(([href, name, fruit], i) => (
            <Link key={href} href={href} style={{ '--i': i }} aria-current={path === href ? 'page' : undefined} onClick={(e) => { turn(false); if (href === '/') goHome(path)(e); }}>
              <img src={`/art/${fruit}-small.webp`} alt="" width="34" height="34" loading="lazy" />{name}
            </Link>
          ))}
        </nav>
        <div className="menu-end" style={{ '--i': PAGES.length }}>
          {who?.signedIn ? (
            <><span>{who.left} of 10 left today</span><form action={leave}><button className="link">Sign out</button></form></>
          ) : signInWith ? <SignInButton way={signInWith} back={path} className="cta small" /> : <span>Made for eating at UCLA</span>}
        </div>
        {practice && <p className="menu-end" style={{ '--i': PAGES.length + 1 }}>Practice mode: on this computer, sign-in and Claude are pretend.</p>}
      </div>
    </div>
  );
}

/** calendar: whether to link to it. It needs accounts to be set up. */
export default function Top({ who, signInWith, calendar, practice }) {
  const path = usePathname();
  const { tone, solid, reading } = useScroll(path);
  return (
    <header className="top" data-reading={reading || undefined} data-solid={solid || undefined} data-tone={tone}>
      <Link href="/" className="wordmark" aria-label="Bruin Lean, home" onClick={goHome(path)}><Logo />Bruin Lean{practice && <span className="practice">Practice</span>}</Link>
      <div className="top-group">
        {who?.signedIn && <Link href="/calendar" className="avatar" aria-label={`${who.name}, open your calendar`}>{who.name.trim()[0]?.toUpperCase() ?? 'B'}</Link>}
        {who && !who.signedIn && signInWith && <SignInButton way={signInWith} back={path} className="top-in">Sign in</SignInButton>}
        <Menu who={who} signInWith={signInWith} path={path} calendar={calendar} practice={practice} />
      </div>
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true"><filter id="goo" colorInterpolationFilters="sRGB" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="8" /><feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 26 -11" /></filter></svg>
    </header>
  );
}
