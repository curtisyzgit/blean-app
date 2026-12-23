import Link from 'next/link';
import { Fruit } from '../fruit';
import { More } from '../icons';
import { TOPICS } from './topics';

export const metadata = { title: 'Know your numbers', description: 'Short guides to calories, protein, fiber and more, with links to people who study them.' };

export default function Numbers() {
  return (
    <div className="page numbers">
      <h1>Know your numbers</h1>
      <p className="lead">What to aim for, and why. Everything here comes from people who study it.</p>
      <div className="cards">{TOPICS.map((t, i) => (
        <Link className="card" key={t.key} href={`/numbers/${t.key}`} data-art={t.art.name} style={{ '--i': i }}>
          <Fruit topic={t} eager={i < 2} sizes={t.art.wide ? '(max-width: 760px) 90vw, 540px' : '(max-width: 760px) 60vw, 300px'} />
          {t.key === 'people' && <img className="fruit friend" src="/art/pear-half-480.webp" alt="" width="480" height="533" loading="lazy" />}
          <h2>{t.brief ?? t.title}</h2>
          <p>{t.short}</p>
          <More>Learn more</More>
        </Link>
      ))}</div>
    </div>
  );
}
