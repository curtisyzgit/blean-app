import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Fruit } from '../../fruit';
import { Icon, More } from '../../icons';
import { TOPICS } from '../topics';
import Big from './big';

export const generateStaticParams = () => TOPICS.map((t) => ({ topic: t.key }));
export async function generateMetadata({ params }) {
  const { topic } = await params;
  const t = TOPICS.find((x) => x.key === topic);
  return t ? { title: t.title, description: t.short } : {};
}

export default async function Topic({ params }) {
  const { topic } = await params;
  const at = TOPICS.findIndex((t) => t.key === topic);
  if (at === -1) notFound();
  const t = TOPICS[at];
  const next = TOPICS[(at + 1) % TOPICS.length];
  return (
    <article className="topic" data-art={t.art.name}>
      <header className="topic-sky" data-sky="">
        <Link href="/numbers" className="topic-back"><Icon name="back" size={16} />Know your numbers</Link>
        <h1>{t.title}</h1>
        {t.big ? <Big {...t.big} /> : <p className="topic-short">{t.short}</p>}
        {t.key === 'people' && <img className="fruit friend" src="/art/pear-half-480.webp" alt="" width="480" height="533" />}
        <Fruit topic={t} eager sizes={t.art.wide ? '(max-width: 760px) 96vw, 520px' : '340px'} />
      </header>
      <div className="topic-say">
        {t.say.map((p) => <p key={p}>{p}</p>)}
        <h2>{t.big ? 'Trusted sources' : 'Who to talk to'}</h2>
        <ul>{t.links.map(([url, name, about]) => (
          <li key={url}><a href={url} {...(url.startsWith('http') && { target: '_blank', rel: 'noreferrer' })}><span><b>{name}</b>{about}</span>{url.startsWith('http') && <Icon name="out" size={20} />}</a></li>
        ))}</ul>
      </div>
      <Link className="topic-next" href={`/numbers/${next.key}`}>
        <Fruit topic={next} sizes="200px" still />
        <span><small className="mono">Next</small><b>{next.brief ?? next.title}</b><More>Keep going</More></span>
      </Link>
    </article>
  );
}
