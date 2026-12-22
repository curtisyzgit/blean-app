// Turns UCLA Dining web pages into plain data. No network access, no guessing:
// anything we can't read becomes null, never 0.
import * as cheerio from 'cheerio';

export const SITE = 'https://dining.ucla.edu';

const clean = (s) => (s ?? '').replace(/\s+/g, ' ').trim();

/** "2026-12-22" -> "December 22, 2026" */
export function longDate(isoDate) {
  return new Date(`${isoDate}T12:00:00Z`).toLocaleDateString('en-US', {
    month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC',
  });
}

/** "/menu-item/?recipe=519" -> { id: "recipe-519", url: "https://..." } */
export function itemFromLink(href) {
  const m = /\/menu-item\/\?(recipe|ingredient)=(\d+)/.exec(href ?? '');
  return m ? { id: `${m[1]}-${m[2]}`, url: `${SITE}/menu-item/?${m[1]}=${m[2]}` } : null;
}

/** "71.11g" with unit "g" -> 71.11. Anything unexpected (like "<1g") -> null. */
export function parseAmount(text, unit) {
  const m = /^(\d[\d,]*(?:\.\d+)?|\.\d+)\s*([a-zµ]*)$/i.exec(clean(text));
  return m && m[2] === unit ? Number(m[1].replaceAll(',', '')) : null;
}

export function parseMenuPage(html, isoDate) {
  const $ = cheerio.load(html);
  const shownDate = clean($('.at-a-glance-page-title').first().text());
  // The site silently shows another day when a date isn't available.
  if (!shownDate.endsWith(longDate(isoDate))) {
    throw new Error(`Wrong date: asked for ${longDate(isoDate)}, page shows "${shownDate || 'no date'}"`);
  }
  const items = [];
  let meal = null;
  $('.category-heading.location-page, .meal-station').each((_, el) => {
    const node = $(el);
    if (!node.hasClass('meal-station')) {
      // Headings outside a station name the meal; those inside name the station.
      if (!node.closest('.meal-station').length) meal = clean(node.find('h2').first().text());
      return;
    }
    const station = clean(node.find('.category-heading h2').first().text());
    node.find('.recipe-card').each((_, card) => {
      const link = itemFromLink($(card).find('a.recipe-detail-link').attr('href'));
      items.push({
        meal,
        station,
        name: clean($(card).find('h3').first().text()),
        item: link?.id ?? null,
        source_url: link?.url ?? null,
      });
    });
  });
  const cards = $('.recipe-card').length;
  if (cards !== items.length) throw new Error(`Page lists ${cards} dishes but only ${items.length} were read`);
  return { shown_date: shownDate, items };
}

/** Opening hours for one date, keyed by location page name; null if that date isn't shown. */
export function parseHoursPage(html, isoDate) {
  const $ = cheerio.load(html);
  const option = $('option').filter((_, o) => clean($(o).text()).endsWith(longDate(isoDate))).first();
  if (!option.length) return null;
  const hours = {};
  $(`.hours-day-panel[data-day-index="${option.attr('value')}"] tbody tr`).each((_, tr) => {
    const slug = /dining\.ucla\.edu\/([^/]+)\//.exec($(tr).find('a').attr('href') ?? '')?.[1];
    if (!slug) return;
    hours[slug] = {};
    $(tr).find('td').slice(1).each((_, td) => {
      hours[slug][$(td).attr('data-label')] = clean($(td).text());
    });
  });
  return hours;
}

export function parseDishPage(html) {
  const $ = cheerio.load(html);
  const page = $('.single-menu-page-content').first();
  const name = clean(page.find('.single-name').first().text());
  if (!name) throw new Error('No dish found on this page');

  const badges = page.find('.single-metadata-item-wrapper')
    .filter((_, el) => !$(el).closest('.single-complex-grid').length)
    .map((_, el) => clean($(el).text())).get().filter(Boolean);

  // Build-your-own pages show 0 for everything until a visitor ticks
  // ingredients, so those zeros are placeholders, not published numbers.
  if (page.find('.single-complex-grid').length) {
    const options = page.find('a.single-ingredient-link').map((_, a) => {
      const link = itemFromLink($(a).attr('href'));
      return { name: clean($(a).text()), item: link?.id ?? null, source_url: link?.url ?? null };
    }).get();
    return { kind: 'build-your-own', name, badges, options, published: null, as_printed: null };
  }

  const nutrition = page.find('#nutrition');
  const asPrinted = {};
  nutrition.find('td').each((_, td) => {
    const label = clean($(td).children('span').first().text());
    if (!label) return;
    const rest = $(td).clone();
    rest.children('span').first().remove();
    asPrinted[label] = clean(rest.text());
  });
  const cal = nutrition.find('.single-calories').first().clone();
  cal.children('span').first().remove();
  const calories = clean(cal.text()) || null;
  if (calories) asPrinted.Calories = calories;

  const serving = nutrition.find('strong').filter((_, s) => /^Serving Size/i.test(clean($(s).text()))).first();
  const servingSize = clean(serving[0]?.nextSibling?.data) || null;
  const allergy = page.find('strong').filter((_, s) => /^Allergens\*?:/i.test(clean($(s).text()))).first();
  const allergyText = clean(allergy[0]?.nextSibling?.data) || null;

  return {
    kind: 'dish',
    name,
    badges,
    published: {
      serving_size: servingSize,
      calories: parseAmount(calories, ''),
      protein_g: parseAmount(asPrinted.Protein, 'g'),
      carbs_g: parseAmount(asPrinted['Total Carbohydrate'], 'g'),
      fat_g: parseAmount(asPrinted['Total Fat'], 'g'),
      allergens: allergyText ? allergyText.split(',').map(clean).filter(Boolean) : null,
    },
    as_printed: { ...asPrinted, 'Serving Size': servingSize, Allergens: allergyText },
  };
}

/** UCLA's ingredient list exactly as printed; null for build-your-own pages, which have none. */
export function parseIngredients(html) {
  const $ = cheerio.load(html);
  const section = $('.single-menu-page-content #ingredient_list').first();
  const heading = section.find('strong').filter((_, s) => /^Ingredients:?$/i.test(clean($(s).text()))).first();
  if (!heading.length) return null;
  let lines = section.find('ul.nolispace > li').map((_, li) => clean($(li).text())).get().filter(Boolean);
  if (!lines.length) lines = [clean(heading[0].nextSibling?.data)].filter(Boolean);
  // UCLA marks allergens per ingredient in bold brackets, like "(Soy,Peanut)".
  const tags = section.find('li strong').map((_, s) => clean($(s).text())).get()
    .flatMap((t) => /^\((.*)\)$/.exec(t)?.[1].split(',') ?? []).map(clean).filter(Boolean);
  return { ingredients: lines, tagged_allergens: [...new Set(tags)].sort() };
}
