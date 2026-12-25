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
  share: <path d="M9 10.5V2.8M5.9 5.7 9 2.6l3.1 3.1M5.6 8H5a1.5 1.5 0 0 0-1.5 1.5v4A1.5 1.5 0 0 0 5 15h8a1.5 1.5 0 0 0 1.5-1.5v-4A1.5 1.5 0 0 0 13 8h-.6" />,
  link: <path d="M7.6 10.4a2.7 2.7 0 0 0 3.9.1l2.2-2.2a2.7 2.7 0 0 0-3.9-3.9L8.9 5.3M10.4 7.6a2.7 2.7 0 0 0-3.9-.1L4.3 9.7a2.7 2.7 0 0 0 3.9 3.9l.9-.9" />,
  photo: <><rect x="3" y="3.5" width="12" height="11" rx="2.5" /><circle cx="6.6" cy="7" r="1.2" /><path d="m3.5 12.5 3-2.8 2.2 1.9 2.8-3 3.2 3.3" /></>,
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

// The logo's two shapes. The photos people share draw them too.
export const BEAR = 'M3.6 24C3.4 18.4 7 14.6 12.6 14C17 13.6 20.4 12.2 24 10.6C27.4 9.2 30.8 9.6 33.2 11.2C33.6 9.6 35 9 36.2 9.6C37.2 10.1 37.5 11.3 37.3 12.4C39.8 13.7 41.2 15.6 42.6 17.2C44.6 17.8 45.4 19.4 44.6 20.8C43 22.3 40 22.2 37.8 22C36.6 23.4 35.8 24.8 35.6 26.4L37.4 32.6L39.6 34.2V35.6H33.4L30.8 28.8L28.6 31.4L29.4 34.2V35.6H23.8L24.4 28.2C21.6 29 18.8 29 16.2 28.4L14 31.6L16.4 34.2V35.6H10.6L9.4 31.4L10 28.6L8.2 30.8L7.4 34V35.6H2.6L3.6 30.4C3.6 28.2 3.7 26 3.6 24Z';
export const BEAR_GROUND = 'M1.5 42.4Q24 36.6 46.5 42.4';

/** The logo: a bear walking along the horizon. The bear takes the color of the words beside it. Our own drawing. */
export function Logo({ width = 34 }) {
  return (
    <svg className="logo-bear" width={width} height={Math.round(width * 0.8)} viewBox="0 7 48 38.4" aria-hidden="true">
      <path fill="currentColor" d={BEAR} />
      <path d={BEAR_GROUND} fill="none" stroke="#FFD100" strokeWidth="2.8" strokeLinecap="round" />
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
