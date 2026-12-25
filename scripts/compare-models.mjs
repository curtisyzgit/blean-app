// Sends the same student messages to each Claude model and compares the answers.
// This costs real money, so it only runs with --spend. Without it, it just shows the price.
//   npm run compare-models                what it would cost (free)
//   npm run compare-models -- --practice  try it with practice replies (free)
//   npm run compare-models -- --spend     really run it
import { mkdir, writeFile } from 'node:fs/promises';
import { FORM, RULES, currentForm, menuFor, practiceForm, readForm } from '../lib/box.mjs';
import { askClaude, mostItCouldCost } from '../lib/claude.mjs';
import { loadDay, savedDates } from '../lib/foods.mjs';
import { makePlans } from '../lib/planner.mjs';
import { cleanRequest } from '../lib/request.mjs';
import { MODELS } from '../lib/settings.mjs';
import { MESSAGES } from '../tests/messages.mjs';

const STOP_AT = 4; // dollars: no new messages are sent after this much in one run
const AT_ONCE = 5;
const spend = process.argv.includes('--spend');
const practice = process.argv.includes('--practice');

// Use the saved day with the most food on it.
const days = await Promise.all((await savedDates()).map((d) => loadDay(d)));
const [day, menu] = days.map((d) => [d, menuFor(d)]).sort((a, b) => b[1].ids.length - a[1].ids.length)[0];
const base = cleanRequest({ calories: 2800, protein: 140, meals: { breakfast: 'hill', lunch: 'hill', dinner: 'hill', snack: 'hill' } });
const current = currentForm(base, menu);
const characters = RULES.length + menu.text.length + JSON.stringify(FORM).length + 1500;

let total = 0;
async function ask(model, { say, want }) {
  if (total >= STOP_AT) return { say, skipped: true };
  const started = Date.now();
  const answer = practice ? { form: practiceForm(say, current, menu, day), dollars: 0 }
    : await askClaude({ system: [RULES, menu.text], content: JSON.stringify({ current, message: say }), form: FORM, model });
  const seconds = (Date.now() - started) / 1000;
  const dollars = answer.dollars ?? mostItCouldCost(characters, 0, model);
  total += dollars;
  if (answer.failed) return { say, seconds, dollars, ok: false, result: `failed (${answer.why})` };
  const read = answer.refused ? { kind: 'off_topic' } : readForm(answer.form, { base, message: say, day, menu });
  let result = read.question ? `asks: ${read.question}` : read.kind;
  if (read.kind === 'request') {
    try {
      result = makePlans(day, read.request).plans
        .map((p) => p.meals.filter((m) => !m.done).map((m) => m.items[0]?.name ?? 'open').join(' + ')).join(' / ');
    } catch (err) { result = `no options: ${err.message}`; }
  }
  return { say, seconds, dollars, ok: Boolean(want(read)), result };
}

async function compare() {
  const report = [`# Claude models compared on ${MESSAGES.length} student messages`, '', `Menu for ${day.date}. Each option lists the first food of each meal.`, ''];
  for (const model of practice ? ['practice'] : Object.keys(MODELS)) {
    // The first message saves the menu on Claude's side, which makes the rest cheaper.
    const rows = [await ask(model, MESSAGES[0])];
    for (let i = 1; i < MESSAGES.length; i += AT_ONCE) rows.push(...await Promise.all(MESSAGES.slice(i, i + AT_ONCE).map((m) => ask(model, m))));
    const done = rows.filter((r) => !r.skipped);
    if (!done.length) { console.log(`${model}: skipped, the $${STOP_AT} limit was reached`); continue; }
    const times = done.map((r) => r.seconds).sort((a, b) => a - b);
    const each = done.reduce((s, r) => s + r.dollars, 0) / done.length;
    const line = `${model}: ${done.filter((r) => r.ok).length} of ${done.length} right, about ${times[Math.floor(times.length / 2)].toFixed(1)} s and $${each.toFixed(4)} each`;
    console.log(line);
    report.push(`## ${line}`, '', ...rows.map((r) => `- ${r.skipped ? 'SKIPPED' : r.ok ? 'right' : '**WRONG**'}: "${r.say}" → ${r.result ?? ''}`), '');
  }
  await mkdir('.data', { recursive: true });
  await writeFile('.data/comparison.md', report.join('\n'));
  console.log(`Spent $${total.toFixed(2)}. Full answers: .data/comparison.md`);
}

console.log(`${MESSAGES.length} messages, menu for ${day.date} (${menu.ids.length} foods)`);
if (spend && !process.env.ANTHROPIC_API_KEY) {
  console.log('There is no Claude key on this computer yet. Put ANTHROPIC_API_KEY in the .env.local file first.');
} else if (spend || practice) {
  await compare();
} else {
  for (const model of Object.keys(MODELS)) console.log(`${model}: at most $${(mostItCouldCost(characters, 0, model) * MESSAGES.length).toFixed(2)}, usually much less`);
  console.log(`It stops by itself around $${STOP_AT}. Add -- --spend to really run it.`);
}
