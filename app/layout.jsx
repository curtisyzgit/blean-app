import Link from 'next/link';
import './globals.css';

export const metadata = {
  title: 'Blean',
  description: 'Options for a full day of eating at UCLA that hit your calorie and protein goals.',
};
export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#fbfaf6' };

export default function Layout({ children }) {
  return (
    <html lang="en">
      <body>
        <header className="top">
          <Link href="/" className="logo">Blean</Link>
          <nav><Link href="/">Options</Link><Link href="/foods">Foods</Link><Link href="/learn">Learn</Link></nav>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
