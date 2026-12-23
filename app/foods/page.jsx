import { connection } from 'next/server';
import { CATEGORIES } from '../../lib/classify.mjs';
import { allPlaces, loadAllFoods, menuCoverage } from '../../lib/foods.mjs';
import { currentRatios } from '../../lib/today.mjs';
import { canEdit } from '../can-edit';
import { dateText } from '../words';
import Editor from './editor';

export const metadata = { title: 'Foods', description: 'Look up any food we know at UCLA, with its published calories and protein.' };

export default async function Foods() {
  await connection();
  const editable = canEdit();
  const [all, places, coverage] = await Promise.all([currentRatios().then(loadAllFoods), allPlaces(), editable ? menuCoverage() : []]);
  // Ingredient text is long, so leave it out of what the browser downloads.
  const foods = all.map(({ ingredients, tagged_allergens, ...food }) => food);
  return (
    <div className="page narrow">
      <Editor foods={foods} categories={CATEGORIES} editable={editable} places={places} />
      {editable && (
        <details className="foods-saved"><summary>Menus saved so far: {coverage.length} {coverage.length === 1 ? 'day' : 'days'}</summary>
          <ul>{coverage.map((d) => <li key={d.date}><b>{dateText(d.date, { weekday: 'short', month: 'short', day: 'numeric' })}</b> {d.places.map((p) => `${p.name} (${p.count})`).join(', ')}</li>)}</ul>
        </details>
      )}
    </div>
  );
}
