'use client';

import { useEffect, useRef } from 'react';
import { createSky } from './sky';

export const CURVE = 1.45; // How round the horizon is: its radius compared with the screen's width.
/** How far the horizon has dropped below its highest point, x pixels from the middle. */
export const dropAt = (x, wide) => { const r = CURVE * wide; return r - Math.sqrt(Math.max(0, r * r - x * x)); };

// Where everything should be at each stage. The CSS starts the page in the same place as "ask".
const LOOKS = {
  ask: ({ wide, tall }) => { const size = Math.min(276, wide * 0.5, tall * 0.3); return { horizon: tall * 0.765, size, lift: size * 0.12, x: wide / 2, light: 1, reach: tall * 0.62, turn: 3 }; },
  thinking: (s) => { const { size } = LOOKS.ask(s); return { horizon: s.tall * 0.85, size, lift: size * 0.47, x: s.wide / 2, light: 1.3, reach: s.tall * 0.7, turn: 75 }; },
  options: ({ wide, horizon, x, busy }) => { const size = wide < 760 ? 46 : 58; return { horizon, size, lift: size / 2 - 2, x: x ?? wide / 2, light: 1, reach: horizon * 0.54, turn: busy ? 260 : 0 }; },
};
// How quickly each thing follows, as [pull, brake]. A little looseness makes it feel like it has weight.
const FEEL = { horizon: [70, 15], size: [80, 17], lift: [60, 13], x: [46, 11.5], light: [40, 13], reach: [70, 15], turn: [16, 8] };

/**
 * The sky, the orange and the ground. stage: 'ask' | 'thinking' | 'options'.
 * horizon: pixels from the top, for 'options'. x: where the orange should roll to.
 */
export default function Scene({ stage, horizon = 0, x = null, busy = false }) {
  const box = useRef(null);
  const wanted = useRef({ stage, horizon, x, busy });
  const engine = useRef(null);

  useEffect(() => {
    wanted.current = { stage, horizon, x, busy };
    engine.current?.aim();
  }, [stage, horizon, x, busy]);

  useEffect(() => {
    const scene = box.current;
    const [canvas, sun, slice, ground, mark] = ['canvas', '.sun', '.sun img', '.ground', '.sky-mark'].map((s) => scene.querySelector(s));
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    let sky = null;
    try { sky = createSky(canvas); } catch { /* The plain CSS sky underneath stays. */ }
    let size = { wide: scene.clientWidth, tall: scene.clientHeight };
    const now = {};
    let angle = 0;
    let [frame, last, drawn, visible] = [0, 0, 0, true];

    const target = () => LOOKS[wanted.current.stage]({ ...size, ...wanted.current });
    function aim(jump = false) {
      for (const [key, to] of Object.entries(target())) {
        if (jump || still.matches || !now[key]) now[key] = { value: to, to, speed: 0 };
        else now[key].to = to;
      }
      if (!frame) paint(performance.now());
    }
    function move(seconds) {
      const before = now.x.value;
      for (let left = Math.min(0.1, seconds); left > 0; left -= 1 / 120) {
        const dt = Math.min(left, 1 / 120);
        for (const [key, s] of Object.entries(now)) {
          const [pull, brake] = FEEL[key];
          s.speed += (pull * (s.to - s.value) - brake * s.speed) * dt;
          s.value += s.speed * dt;
        }
      }
      // On the horizon the orange really rolls: it turns as far as it travels.
      const rolled = wanted.current.stage === 'options' ? ((now.x.value - before) / (now.size.value / 2)) * (180 / Math.PI) : 0;
      angle = (angle + now.turn.value * Math.min(0.1, seconds) + rolled) % 360;
    }
    function place() {
      const { horizon: h, size: d, lift, x: across } = Object.fromEntries(Object.entries(now).map(([k, s]) => [k, s.value]));
      // Scrolling down makes the orange set a little.
      const sinking = wanted.current.stage === 'options' ? 0 : Math.max(0, window.scrollY) * 0.16;
      const y = h + dropAt(across - size.wide / 2, size.wide) - lift + sinking;
      sun.style.width = `${d.toFixed(2)}px`;
      sun.style.transform = `translate(${(across - d / 2).toFixed(2)}px, ${(y - d / 2).toFixed(2)}px)`;
      slice.style.transform = `rotate(${angle.toFixed(2)}deg)`;
      ground.style.transform = `translateY(${h.toFixed(2)}px)`;
      mark.style.height = `${h.toFixed(0)}px`;
      if (!sky) scene.style.setProperty('--hy', `${h.toFixed(1)}px`);
    }
    const settled = () => Object.entries(now).every(([k, s]) => k === 'turn' || (Math.abs(s.to - s.value) < 0.05 && Math.abs(s.speed) < 0.5));
    function paint(time) {
      frame = 0;
      const seconds = Math.min(0.1, Math.max(0, time - (last || time)) / 1000);
      last = time;
      const resting = settled();
      if (!resting || now.turn.value > 0.01) move(seconds);
      place();
      // Full speed while things move, half speed while only the light drifts.
      if (sky && (!resting || still.matches || time - drawn > 30)) {
        sky.draw({ time: still.matches ? 0 : time / 1000, horizon: now.horizon.value, radius: CURVE * size.wide, light: now.light.value, reach: now.reach.value, spot: now.x.value * 0.35 + (size.wide / 2) * 0.65 });
        drawn = time;
      }
      if (visible && !still.matches) frame = requestAnimationFrame(paint);
    }
    function resize() {
      size = { wide: scene.clientWidth, tall: scene.clientHeight };
      sky?.resize();
      aim(true);
      if (!frame) paint(performance.now());
    }
    engine.current = { aim };
    resize();
    if (sky) scene.dataset.painted = '';
    scene.dataset.live = '';

    const watchSize = new ResizeObserver(([e]) => { if (Math.abs(e.contentRect.width - size.wide) > 0.5 || Math.abs(e.contentRect.height - size.tall) > 0.5) resize(); });
    watchSize.observe(scene);
    // Rest completely while nobody can see it.
    const watchView = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      last = 0;
      if (visible && !frame) frame = requestAnimationFrame(paint);
    }, { rootMargin: '80px' });
    watchView.observe(scene);
    const lost = (e) => { e.preventDefault(); sky = null; delete scene.dataset.painted; };
    canvas.addEventListener('webglcontextlost', lost);
    const onStill = () => aim(true);
    still.addEventListener('change', onStill);
    return () => {
      visible = false;
      cancelAnimationFrame(frame);
      frame = 0;
      watchSize.disconnect();
      watchView.disconnect();
      canvas.removeEventListener('webglcontextlost', lost);
      still.removeEventListener('change', onStill);
    };
  }, []);

  return (
    <div className="scene" ref={box} aria-hidden="true">
      <i className="sky-mark" data-sky="" />
      <canvas />
      <div className="sun"><img src="/art/orange-560.webp" alt="" width="960" height="964" fetchPriority="high" srcSet="/art/orange-560.webp 560w, /art/orange-960.webp 960w" sizes="(max-width: 640px) 50vw, 276px" /></div>
      <div className="ground" />
    </div>
  );
}
