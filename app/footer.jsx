import Link from 'next/link';
import { accountsOn, typingOn } from '../lib/ready.mjs';
import { Orange } from './icons';
import Shore from './shore';

const LINKS = [
  ['Eat', [['/', 'Plan a day'], ['/calendar', 'Calendar'], ['/foods', 'Foods']]],
  ['Learn', [['/numbers', 'Know your numbers'], ['/numbers/calories', 'Calories'], ['/numbers/protein', 'Protein']]],
  ['Fine print', [['/privacy', 'Privacy'], ['/credits', 'Picture credits']]],
];

export default function Footer() {
  return (
    <footer className="footer" data-sky="">
      <div className="footer-in">
        <div className="footer-say">
          <p className="footer-word"><Orange width={32} />Bruin Lean</p>
          <p>{typingOn() ? 'Three good days of eating at UCLA, from one sentence.' : 'Three good options for a day of eating at UCLA.'}</p>
        </div>
        <nav className="footer-links" aria-label="More pages">{LINKS.map(([name, links]) => (
          <div key={name}><h2>{name}</h2>{links.filter(([href]) => href !== '/calendar' || accountsOn()).map(([href, text]) => <Link key={href} href={href}>{text}</Link>)}</div>
        ))}</nav>
        <p className="footer-fine">Numbers come from UCLA Dining and each restaurant, plus our own estimates where marked. If you have an allergy, check with dining staff: allergen lists can be wrong. Made by a student. Not run by UCLA.</p>
      </div>
      <Shore />
    </footer>
  );
}
