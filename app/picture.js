// Paints the photos people save: one day, or their month. It all happens on their own device,
// with the same sky, orange and fonts as the site, so nothing is uploaded.
import { BEAR, BEAR_GROUND } from './icons';
import { CURVE, dropAt } from './scene';
import { createSky } from './sky';
import { SLOT_NAMES, dateText, nice } from './words';

const WIDE = 1080;
const [SHORTEST, TALLEST] = [1350, 1920]; // From an Instagram post to a story.
const SIDE = 76;
const FOOT = 150; // room for the name at the bottom
const [INK, SOFT, BLUE] = ['#0c2539', '#50657a', '#2774AE'];

const picture = (src) => new Promise((done, fail) => { const img = new Image(); img.onload = () => done(img); img.onerror = fail; img.src = src; });

/** The site's own fonts, ready to use on a canvas. */
async function loadFonts() {
  const css = getComputedStyle(document.documentElement);
  const [head, body, mono] = ['head', 'body', 'mono'].map((n) => css.getPropertyValue(`--font-${n}`).trim() || 'sans-serif');
  const fonts = { head: (px) => `600 semi-condensed ${px}px ${head}, sans-serif`, body: (px) => `500 ${px}px ${body}, sans-serif`, mono: (px) => `400 ${px}px ${mono}, monospace` };
  await Promise.all(Object.values(fonts).map((f) => document.fonts.load(f(40), 'Aé0'))).catch(() => {});
  return fonts;
}

/** Breaks words into lines that fit. */
function linesOf(ctx, text, most) {
  const lines = [];
  for (const word of text.split(' ')) {
    const longer = lines.length ? `${lines.at(-1)} ${word}` : word;
    if (lines.length && ctx.measureText(longer).width <= most) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}

/** Writes pieces side by side in the middle: [[text, font], …]. */
function centered(ctx, y, pieces, gap = 0) {
  const widths = pieces.map(([text, font]) => { ctx.font = font; return ctx.measureText(text).width; });
  let x = (WIDE - widths.reduce((a, b) => a + b, 0) - gap * (pieces.length - 1)) / 2;
  pieces.forEach(([text, font], i) => { ctx.font = font; ctx.fillText(text, x, y); x += widths[i] + gap; });
}

/** The sky down to the horizon, then the white ground. between() paints what's in front of one and behind the other. */
function backdrop(ctx, tall, horizon, reach, between = () => {}) {
  const radius = CURVE * WIDE;
  let sky = null;
  const canvas = document.createElement('canvas');
  try {
    sky = createSky(canvas);
    sky.resize([WIDE, Math.round(horizon + dropAt(WIDE / 2, WIDE) + 4)]);
    sky.draw({ time: 0, horizon, radius, light: 1, reach, spot: WIDE / 2 });
    ctx.drawImage(canvas, 0, 0);
    canvas.getContext('webgl').getExtension('WEBGL_lose_context')?.loseContext(); // Browsers only allow a few of these at once.
  } catch { sky = null; }
  if (!sky) {
    const blue = ctx.createRadialGradient(WIDE / 2, horizon + radius, radius, WIDE / 2, horizon + radius, radius + horizon);
    [[0, '#cdeaff'], [0.13, '#a9ddff'], [0.36, '#6aaedd'], [0.62, '#3a83b9'], [1, '#205f92']].forEach(([at, color]) => blue.addColorStop(at, color));
    ctx.fillStyle = blue;
    ctx.fillRect(0, 0, WIDE, horizon + 200);
  }
  between();
  const ground = ctx.createRadialGradient(WIDE / 2, horizon + radius, radius - 130, WIDE / 2, horizon + radius, radius);
  ground.addColorStop(0, '#fff');
  ground.addColorStop(1, '#e4f4ff');
  ctx.fillStyle = ground;
  ctx.beginPath();
  ctx.arc(WIDE / 2, horizon + radius, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, horizon + 260, WIDE, tall);
}

/** The painted orange, by its middle. */
function drawOrange(ctx, orange, x, y, size, turn) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.drawImage(orange, -size / 2, -size / 2, size, (size * orange.height) / orange.width);
  ctx.restore();
}

/** The logo, name and address along the bottom. */
function signature(ctx, tall, fonts) {
  ctx.save();
  ctx.translate(SIDE, tall - 104);
  ctx.scale(1.35, 1.35);
  ctx.translate(0, -7);
  ctx.fillStyle = BLUE;
  ctx.fill(new Path2D(BEAR));
  ctx.strokeStyle = '#FFD100';
  ctx.lineWidth = 2.8;
  ctx.lineCap = 'round';
  ctx.stroke(new Path2D(BEAR_GROUND));
  ctx.restore();
  ctx.fillStyle = BLUE;
  ctx.font = fonts.head(38);
  ctx.fillText('Bruin Lean', SIDE + 84, tall - 66);
  ctx.fillStyle = SOFT;
  ctx.font = fonts.body(26);
  ctx.textAlign = 'right';
  ctx.fillText(window.location.host, WIDE - SIDE, tall - 66);
  ctx.textAlign = 'left';
}

const asJpeg = (canvas) => new Promise((done, fail) => { canvas.toBlob((blob) => (blob ? done(blob) : fail(new Error('No photo'))), 'image/jpeg', 0.93); });

const grams = ({ protein, carbs, fat }) => [[protein, 'protein'], [carbs, 'carbs'], [fat, 'fat']].filter(([n]) => typeof n === 'number');

/** Paints a photo. body(ctx, y, size, draw) writes the list, or only measures it, and returns where it ended. */
async function paint({ over, big, macros, body }) {
  const [fonts, orange] = await Promise.all([loadFonts(), picture('/art/orange-960.webp')]);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  // Measure first, so the photo is as tall as the food needs. A very long day gets slightly smaller words.
  const under = dropAt(WIDE / 2 - SIDE, WIDE) + 70; // where the list can start, below the curve
  let [horizon, size] = [490, 1];
  let needed = body(ctx, 0, size, fonts, false);
  while (horizon + under + needed + FOOT > TALLEST && size > 0.6) { size -= 0.04; needed = body(ctx, 0, size, fonts, false); }
  const tall = Math.round(Math.min(TALLEST, Math.max(SHORTEST, horizon + under + needed + FOOT)));
  horizon += Math.min(90, Math.max(0, tall - (horizon + under + needed + FOOT)) / 2); // Share out any space left over.
  canvas.width = WIDE;
  canvas.height = tall;
  backdrop(ctx, tall, horizon, horizon * 0.92, () => drawOrange(ctx, orange, WIDE / 2, horizon + 18, 300, -0.2));
  signature(ctx, tall, fonts);

  ctx.fillStyle = '#fff';
  const top = horizon - 490;
  centered(ctx, 104 + top * 0.5, [[over.toUpperCase(), fonts.mono(27)]]);
  centered(ctx, 224 + top * 0.6, [[big, fonts.head(124)], ['cal', fonts.head(50)]], 16);
  centered(ctx, 296 + top * 0.6, grams(macros).flatMap(([n, name], i) => [[`${i ? '     ' : ''}${nice(n)}g`, fonts.head(40)], [` ${name}`, fonts.body(31)]]));
  body(ctx, horizon + under, size, fonts, true);
  return asJpeg(canvas);
}

/** Adds up carbs or fat. Null when any food doesn't list it, so a photo never shows a number that's too low. */
const addUp = (list) => (list.length && list.every((n) => typeof n === 'number') ? list.reduce((a, b) => a + b, 0) : null);

/** One option, as shown on screen. Goals are never on it. */
export function dayPicture(date, plan) {
  const meals = plan.meals.filter((m) => m.items.length);
  const items = meals.flatMap((m) => m.items);
  return paint({
    over: dateText(date, { weekday: 'long', month: 'long', day: 'numeric' }), big: nice(plan.total.calories),
    macros: { protein: plan.total.protein, carbs: addUp(items.map((i) => i.more.carbs_g)), fat: addUp(items.map((i) => i.more.fat_g)) },
    body(ctx, from, size, fonts, draw) {
      let y = from;
      const write = (text, x, font, color, right) => { if (!draw) return; ctx.font = font; ctx.fillStyle = color; ctx.textAlign = right ? 'right' : 'left'; ctx.fillText(text, x, y); ctx.textAlign = 'left'; };
      meals.forEach((m, n) => {
        y += (n ? 84 : 10) * size;
        const label = SLOT_NAMES[m.slot].toUpperCase();
        ctx.font = fonts.mono(24 * size);
        const after = SIDE + ctx.measureText(label).width + 20 * size;
        write(label, SIDE, fonts.mono(24 * size), BLUE);
        write(`${m.place}${m.noMealSwipes ? ', no meal swipes' : ''}`, after, fonts.body(28 * size), SOFT);
        write(`${nice(m.calories)} cal`, WIDE - SIDE, fonts.body(28 * size), SOFT, true);
        y += 10 * size;
        for (const i of m.items) {
          const font = fonts.head(48 * size);
          ctx.font = font;
          for (const line of linesOf(ctx, `${i.name}${i.servings > 1 ? ` ×${i.servings}` : ''}`, WIDE - 2 * SIDE)) { y += 56 * size; write(line, SIDE, font, INK); }
        }
      });
      return y - from + 34;
    },
  });
}

const ORANGE_STEP = 134; // from one day to the next

/** A month of oranges: one for every day saved, up to today. month: "2026-12". days: [{ day, calories, protein, meals }]. */
export async function monthPicture({ month, days, today }) {
  const [fonts, orange] = await Promise.all([loadFonts(), picture('/art/orange-560.webp')]);
  const [year, number] = month.split('-').map(Number);
  const length = new Date(Date.UTC(year, number, 0)).getUTCDate();
  const start = new Date(Date.UTC(year, number - 1, 1)).getUTCDay();
  const rows = Math.ceil((start + length) / 7);
  const tall = 1350 + (rows - 5) * ORANGE_STEP;
  const canvas = document.createElement('canvas');
  canvas.width = WIDE;
  canvas.height = tall;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, WIDE, tall);
  backdrop(ctx, tall, 262, 330);

  const saved = new Set(days.map((d) => Number(d.day.slice(8))));
  let [run, best] = [0, 0];
  for (let n = 1; n <= length; n++) { run = saved.has(n) ? run + 1 : 0; best = Math.max(best, run); }
  ctx.fillStyle = '#fff';
  centered(ctx, 128, [[dateText(`${month}-01`, { month: 'long', ...(month.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }) }), fonts.head(92)]]);
  centered(ctx, 194, [[`${saved.size} ${saved.size === 1 ? 'day' : 'days'}${best < 2 ? '' : best === saved.size ? ' in a row' : `, ${best} in a row`}`, fonts.body(34)]]);

  ctx.textAlign = 'center';
  const left = WIDE / 2 - 3 * ORANGE_STEP;
  ctx.fillStyle = SOFT;
  ctx.font = fonts.mono(24);
  [...'SMTWTFS'].forEach((letter, i) => ctx.fillText(letter, left + i * ORANGE_STEP, 384));
  for (let n = 1; n <= length; n++) {
    const [x, y] = [left + ((n - 1 + start) % 7) * ORANGE_STEP, 470 + Math.floor((n - 1 + start) / 7) * ORANGE_STEP];
    if (saved.has(n)) {
      ctx.save();
      Object.assign(ctx, { shadowColor: 'rgba(190, 96, 10, .28)', shadowBlur: 20, shadowOffsetY: 10 });
      drawOrange(ctx, orange, x, y, 112, n * 0.7 - 0.3); // Each one is turned a little differently.
      ctx.restore();
    } else {
      ctx.fillStyle = '#e3eef7';
      ctx.beginPath();
      ctx.arc(x, y, `${month}-${String(n).padStart(2, '0')}` > today ? 7 : 17, 0, Math.PI * 2); // Days still to come are smaller.
      ctx.fill();
    }
  }

  const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
  // A day with a meal already eaten doesn't know its carbs or fat, so these need at least half the days.
  const known = (key) => { const list = days.map((d) => addUp(d.meals.flatMap((m) => (m.items.length ? m.items.map((i) => i[key]) : [null])))).filter((n) => n !== null); return list.length * 2 >= days.length ? mean(list) : null; };
  const facts = [[nice(mean(days.map((d) => d.calories))), 'cal a day'], ...grams({ protein: mean(days.map((d) => d.protein)), carbs: known('carbs'), fat: known('fat') }).map(([n, name]) => [`${nice(n)}g`, name])];
  const wide = (WIDE - 2 * SIDE) / 4;
  facts.forEach(([value, name], i) => {
    const x = WIDE / 2 + (i - (facts.length - 1) / 2) * wide;
    ctx.fillStyle = INK;
    ctx.font = fonts.head(46);
    ctx.fillText(value, x, tall - 200);
    ctx.fillStyle = SOFT;
    ctx.font = fonts.body(26);
    ctx.fillText(name, x, tall - 162);
  });
  ctx.textAlign = 'left';
  signature(ctx, tall, fonts);
  return asJpeg(canvas);
}
