'use client';

import Lost from './lost';

export default function Failed({ reset }) {
  return <Lost title="Something went wrong"><p className="lead">It&rsquo;s us, not you. Trying again usually fixes it.</p><button type="button" className="cta" onClick={reset}>Try again</button></Lost>;
}
