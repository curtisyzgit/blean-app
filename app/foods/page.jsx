import { connection } from 'next/server';
import { CATEGORIES } from '../../lib/classify.mjs';
import { allPlaces, loadAllFoods, menuCoverage } from '../../lib/foods.mjs';
import { canEdit } from '../can-edit';
import Editor from './editor';

export const metadata = { title: 'Foods · Blean' };

export default async function Foods() {
  await connection();
  const [all, coverage, places] = await Promise.all([loadAllFoods(), menuCoverage(), allPlaces()]);
  // Ingredient text is long, so leave it out of what the browser downloads.
  const foods = all.map(({ ingredients, tagged_allergens, ...food }) => food);
  return (
    <>
      <h1>Foods</h1>
      <p className="lead">Fix a number or add a food. The original published numbers are always kept.</p>
      <details className="card coverage">
        <summary>Saved menus: {coverage.length} {coverage.length === 1 ? 'day' : 'days'}</summary>
        <ul>{coverage.map((d) => (
          <li key={d.date}><strong>{d.date}</strong> {d.places.map((p) => `${p.name} (${p.count})`).join(', ')}</li>
        ))}</ul>
      </details>
      <Editor foods={foods} categories={CATEGORIES} editable={canEdit()}
        places={places} />
    </>
  );
}
