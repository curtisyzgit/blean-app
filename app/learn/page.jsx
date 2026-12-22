export const metadata = { title: 'Learn · Blean' };

// Every link here was opened and checked on 2026-12-22.
const TOPICS = [
  { title: 'Calories', about: 'Your maintenance calories are what keep your weight steady. Start here, then go a little higher to gain or lower to lose.',
    links: [
      ['https://www.niddk.nih.gov/bwp', 'Body Weight Planner', 'National Institutes of Health. Shows the calories to maintain your weight or reach a goal weight. For adults 18 and over.'],
      ['https://www.nal.usda.gov/human-nutrition-and-food-safety/dri-calculator', 'DRI Calculator', 'US Department of Agriculture. Estimates daily calories, plus carbs, fat, fiber and protein. A good second opinion.'],
    ] },
  { title: 'Protein', about: 'If you exercise regularly, 1.4 to 2.0 grams per kilogram of body weight a day is enough for most people to build and keep muscle. That is about 0.6 to 0.9 grams per pound.',
    links: [['https://pubmed.ncbi.nlm.nih.gov/28642676/', 'Protein and exercise', 'International Society of Sports Nutrition. The research review behind that range.']] },
  { title: 'Carbs and fat', about: 'Once calories and protein are set, how you split the rest is mostly up to you. The DRI Calculator above gives a recommended range for each.',
    links: [['https://medlineplus.gov/carbohydrates.html', 'Carbohydrates', 'National Library of Medicine. The types of carbs and where they come from.']] },
  { title: 'Fiber', about: 'Fiber helps you feel full and keeps digestion regular. Set this one as a minimum.',
    links: [['https://medlineplus.gov/dietaryfiber.html', 'Dietary fiber', 'National Library of Medicine. What it does and which foods have it.']] },
  { title: 'Added sugar and saturated fat', about: 'Set these as limits. The American Heart Association suggests keeping each to about 6% of your calories. At 2,000 calories, that is about 30 grams of added sugar and 13 grams of saturated fat.',
    links: [
      ['https://www.heart.org/en/healthy-living/healthy-eating/eat-smart/sugar/added-sugars', 'Added sugars', 'American Heart Association.'],
      ['https://www.heart.org/en/healthy-living/healthy-eating/eat-smart/fats/saturated-fats', 'Saturated fat', 'American Heart Association.'],
    ] },
  { title: 'Talk to someone at UCLA', about: 'Calculators only give estimates. If you have a health condition, or if food or numbers are stressing you out, talk to a person.',
    links: [
      ['https://dining.ucla.edu/about-us/nutrition-education/services-programs/ask-the-dietitian/', 'Ask the Dietitian', 'UCLA Dining.'],
      ['https://www.studenthealth.ucla.edu/', 'Student Health', 'The Ashe Center, which includes nutrition services.'],
      ['https://counseling.ucla.edu/', 'Counseling (CAPS)', 'UCLA Counseling and Psychological Services.'],
    ] },
];

export default function Learn() {
  return (
    <div className="learn">
      <h1>Find your numbers</h1>
      <p className="lead">Trusted places to work out what to aim for.</p>
      {TOPICS.map((t) => (
        <section key={t.title}>
          <h2>{t.title}</h2>
          <p>{t.about}</p>
          <ul>{t.links.map(([url, name, who]) => (
            <li key={url}><a href={url} target="_blank" rel="noreferrer">{name}</a><span className="small">{who}</span></li>
          ))}</ul>
        </section>
      ))}
    </div>
  );
}
