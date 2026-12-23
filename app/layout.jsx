import { Suspense } from 'react';
import { Azeret_Mono, Pathway_Extreme, Work_Sans } from 'next/font/google';
import { claudeStatus } from '../lib/claude.mjs';
import { signInWith } from '../lib/person.mjs';
import { accountsOn, typingOn } from '../lib/ready.mjs';
import Footer from './footer';
import Top from './top';
import { whoIsHere } from './who';
import './globals.css';
import './home.css';
import './pages.css';

// The fonts are copied into the site when it's built, so visitors never contact Google for them.
const head = Pathway_Extreme({ subsets: ['latin'], axes: ['opsz', 'wdth'], variable: '--font-head', display: 'swap', adjustFontFallback: false });
const body = Work_Sans({ subsets: ['latin'], variable: '--font-body', display: 'swap' });
const mono = Azeret_Mono({ subsets: ['latin'], weight: '400', variable: '--font-mono', display: 'swap' });

export const metadata = {
  title: { default: 'Bruin Lean', template: '%s · Bruin Lean' },
  description: typingOn() ? 'Say what you feel like eating at UCLA and get three options for your day that hit your calories and protein.' : 'Get three options for a day of eating at UCLA that hit your calories and protein.',
  applicationName: 'Bruin Lean',
  openGraph: { siteName: 'Bruin Lean', type: 'website', locale: 'en_US' },
};
export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#ffffff' };

async function TopForYou() {
  const { signedIn, name, left } = await whoIsHere();
  return <Top who={{ signedIn, name, left }} signInWith={signInWith()} calendar={accountsOn()} practice={signInWith() === 'practice' || claudeStatus() === 'practice'} />;
}

export default function Layout({ children }) {
  return (
    <html lang="en" data-scroll-behavior="smooth" className={`${head.variable} ${body.variable} ${mono.variable}`}>
      <body>
        <Suspense fallback={<Top calendar={accountsOn()} />}><TopForYou /></Suspense>
        <main>{children}</main>
        <Footer />
      </body>
    </html>
  );
}
