'use client';

/** The guide's one big number. Its digits pop in one after another, like the totals do. */
export default function Big({ text, unit = '', about }) {
  return (
    <p className="big">
      <span className="hidden">{text}{unit}</span>
      <span className="digits" aria-hidden="true">
        {[...text].map((c, i) => <span className="digit" key={i}>{c === ' ' ? ' ' : <span className="digit-in" style={{ '--order': i, '--delay': '250ms' }}>{c}</span>}</span>)}
        {unit && <small className="digit"><span className="digit-in" style={{ '--order': text.length, '--delay': '250ms' }}>{unit}</span></small>}
      </span>
      <span>{about}</span>
    </p>
  );
}
