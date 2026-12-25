// Small line drawings, all in the same weight, so buttons look like one family.
const PATHS = {
  goal: <><circle cx="9" cy="9" r="6.5" /><circle cx="9" cy="9" r="2.5" /></>,
  meals: <path d="M3 9h12a6 6 0 0 1-12 0ZM6 3.5v2M9 2.5v3M12 3.5v2" />,
  diet: <path d="M4 14C3 8 7 3.5 14.5 3.5 14.5 11 10 15 4 14Zm0 0 6-6" />,
  day: <><rect x="3" y="4" width="12" height="11" rx="3" /><path d="M3 8h12M6.5 2.5v3M11.5 2.5v3" /></>,
  tune: <><path d="M3 6h6M13 6h2M3 12h2M9 12h6" /><circle cx="11" cy="6" r="1.9" /><circle cx="7" cy="12" r="1.9" /></>,
  swap: <path d="M3.5 6.5h10M10.5 3.5l3 3-3 3M14.5 11.5h-10M7.5 8.5l-3 3 3 3" />,
  close: <path d="M4.5 4.5l9 9M13.5 4.5l-9 9" />,
  check: <path d="M3.5 9.5l3.7 3.7 7.3-8.2" />,
  less: <path d="M3.5 9h11" />,
  more: <path d="M9 3.5v11M3.5 9h11" />,
  back: <path d="M11 3.5 5.5 9l5.5 5.5" />,
  next: <path d="M7 3.5 12.5 9 7 14.5" />,
  down: <path d="M3.5 7 9 12.5 14.5 7" />,
  camera: <><path d="M3 7a2 2 0 0 1 2-2h1.2l.9-1.5h3.8L11.8 5H13a2 2 0 0 1 2 2v5.5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" /><circle cx="9" cy="9.5" r="2.4" /></>,
  save: <path d="M5 3.5h8a.8.8 0 0 1 .8.8V15L9 11.8 4.2 15V4.3a.8.8 0 0 1 .8-.8Z" />,
  shuffle: <path d="M3 5.5h2.5l6 7H15M3 12.5h2.5l1.5-1.7M10 7.2l1.5-1.7H15M13 3.5l2 2-2 2M13 10.5l2 2-2 2" />,
  search: <><circle cx="8" cy="8" r="4.5" /><path d="m11.5 11.5 3 3" /></>,
  out: <path d="M7 11 13 5M8 5h5v5" />,
};

export function Icon({ name, size = 18 }) {
  return <svg className="icon" width={size} height={size} viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{PATHS[name]}</svg>;
}

/** An icon that changes into another one with a little blur, so the switch feels soft. */
export function IconSwap({ names, show, size }) {
  return <span className="icon-swap" aria-hidden="true">{names.map((n) => <span key={n} data-on={n === show || undefined}><Icon name={n} size={size} /></span>)}</span>;
}

/** The logo: a bear peeking over the horizon. */
/** The logo: a determined bear in UCLA blue and gold, with a gym sweatband. Our own drawing. */
export function Logo({ width = 30 }) {
  const blue = '#2774AE', gold = '#FFD100', dark = '#003B5C';
  return (
    <svg className="logo-bear" width={width} height={width} viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="9.5" cy="10" r="6" fill={blue} stroke={gold} strokeWidth="2" />
      <circle cx="30.5" cy="10" r="6" fill={blue} stroke={gold} strokeWidth="2" />
      <circle cx="9.5" cy="10" r="2.6" fill={gold} />
      <circle cx="30.5" cy="10" r="2.6" fill={gold} />
      <ellipse cx="20" cy="22" rx="15" ry="14" fill={blue} stroke={gold} strokeWidth="2.2" />
      <path d="M6.6 16.2 Q20 11.4 33.4 16.2 L33 19.6 Q20 15 7 19.6 Z" fill={gold} />
      <path d="M12.6 21.6 L17.2 23" stroke={dark} strokeWidth="1.8" strokeLinecap="round" />
      <path d="M27.4 21.6 L22.8 23" stroke={dark} strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="15.3" cy="25" r="1.5" fill={dark} />
      <circle cx="24.7" cy="25" r="1.5" fill={dark} />
      <ellipse cx="20" cy="30" rx="6.6" ry="5" fill="#fff" />
      <path d="M17.6 28.2 Q20 26.8 22.4 28.2 Q20 30.4 17.6 28.2 Z" fill={dark} />
      <path d="M16.8 31.6 Q20 34.2 23.2 31.6" fill="none" stroke={dark} strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

/** "Learn more" with an arrow that perks up when you point at its card. */
export function More({ children }) {
  return (
    <span className="more">{children}
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><path d="M6 4 10 8" /><path d="M10 8 6 12" /></svg>
    </span>
  );
}
