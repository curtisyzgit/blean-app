import Link from 'next/link';
import Lost from './lost';

export const metadata = { title: 'Not here' };

export default function NotFound() {
  return <Lost title="Nothing to eat here"><p className="lead">We looked everywhere, but this page doesn&rsquo;t exist.</p><Link className="cta" href="/">Plan a day</Link></Lost>;
}
