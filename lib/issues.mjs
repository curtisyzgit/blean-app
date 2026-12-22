// Spots published numbers that are missing or can't be right. Never changes them.

/** "13.44oz" -> 13.44, "2lb" -> 32, anything without a weight -> null */
export function ounces(servingSize) {
  const m = /^([\d.]+)\s*(oz|lb)\b/i.exec(servingSize ?? '');
  return m ? Number(m[1]) * (m[2].toLowerCase() === 'lb' ? 16 : 1) : null;
}

export function findIssues(record) {
  if (record.kind === 'build-your-own') return [];
  const p = record.published;
  const issues = [];
  const labels = { serving_size: 'serving size', calories: 'calories', protein_g: 'protein', carbs_g: 'carbs', fat_g: 'fat' };
  for (const [f, label] of Object.entries(labels)) if (p[f] === null) issues.push(`no ${label} published`);
  if (p.calories === 0) issues.push('0 calories');
  if ([p.calories, p.protein_g, p.carbs_g, p.fat_g].every((v) => v !== null)) {
    // Protein and carbs have about 4 calories per gram, fat about 9.
    const estimate = 4 * p.protein_g + 4 * p.carbs_g + 9 * p.fat_g;
    if (Math.abs(estimate - p.calories) > Math.max(25, 0.2 * p.calories)) {
      issues.push(`says ${p.calories} calories, but protein/carbs/fat add up to about ${Math.round(estimate)}`);
    }
  }
  return issues;
}
