import { ViewTransition } from 'react';

/** One of the painted pictures. It glides to its new spot when you open its guide, unless it's still. */
export function Fruit({ topic, sizes = '300px', eager, still }) {
  const { name, sizes: widths, shape } = topic.art;
  const picture = (
    <img className="fruit" src={`/art/${name}-${widths[0]}.webp`} srcSet={widths.map((w) => `/art/${name}-${w}.webp ${w}w`).join(', ')} sizes={sizes}
      width={shape[0]} height={shape[1]} alt="" loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : 'auto'} decoding="async" />
  );
  return still ? picture : <ViewTransition name={`fruit-${topic.key}`} share="morph" default="none">{picture}</ViewTransition>;
}
