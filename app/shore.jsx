'use client';

import { useEffect, useRef } from 'react';

const Layer = ({ name, className }) => (
  <picture className={className}>
    {['avif', 'webp'].map((type) => <source key={type} media="(max-width: 640px)" srcSet={`/art/${name}-phone.${type}`} type={`image/${type}`} />)}
    <source srcSet={`/art/${name}.avif`} type="image/avif" />
    <img src={`/art/${name}.webp`} alt="" width="2400" height="820" loading="lazy" decoding="async" />
  </picture>
);

/** The carved beach at the end of every page. The orange sets as you reach the bottom. */
export default function Shore() {
  const box = useRef(null);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    let frame = 0;
    const place = () => {
      frame = 0;
      const { top, height } = box.current.getBoundingClientRect();
      if (top > innerHeight + 200) return;
      box.current.style.setProperty('--away', Math.min(1, Math.max(0, (top + height - innerHeight) / height)).toFixed(3));
    };
    const soon = () => { frame ||= requestAnimationFrame(place); };
    place();
    addEventListener('scroll', soon, { passive: true });
    addEventListener('resize', soon);
    return () => { cancelAnimationFrame(frame); removeEventListener('scroll', soon); removeEventListener('resize', soon); };
  }, []);
  return (
    <div className="shore" ref={box} aria-hidden="true">
      <picture className="shore-sun"><source srcSet="/art/footer-sun.avif" type="image/avif" /><img src="/art/footer-sun.webp" alt="" width="420" height="422" loading="lazy" /></picture>
      <Layer name="footer-far" className="shore-far" />
      <Layer name="footer-near" className="shore-near" />
    </div>
  );
}
