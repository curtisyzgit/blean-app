# Blean

Blean is a mobile-first website that plans a full day of eating at UCLA to hit a
calorie and protein target. It gives 3 different options for the day based on
food preferences, which meals the user is having, and where each one is (the Hill or
Ackerman), with swap buttons on each item. On screen, say "options", not "plans". Later, students can optionally upload photos of their food
to help improve accuracy.

**The main selling point is the Claude box:** one text box where a user can say anything,
and Claude makes really good options for their day from it. It isn't built yet (see
`IDEAS.md`). Design everything else to support it.

## Rules

- Use Next.js, to be deployed on Vercel.
- Use normal code, not AI, for calorie math.
- For every food, store the original published numbers, the source link, and any
  correction separately. Never overwrite the original.

- For every meal at Panda Express or Taco Bell, show "No meal swipes".

## Working with the owner

- The owner is a total beginner. Explain things in plain English.

## Collecting data from dining.ucla.edu

- Check the site's terms and robots.txt first, and keep requests slow.
- The site only serves menus from yesterday to 5 days ahead. For any other date
  it silently shows yesterday's page, so always check the date printed on the page.
- UCLA's "Allergens" line can be wrong. Some dishes leave out an allergen that
  their own ingredient list names (for example recipe 799, Apple & Peanut Butter
  Box, says "None"). Never present a food as allergen-free based on that line.

## Panda Express and Taco Bell (Ackerman)

- Foods and labels are in `data/restaurants/`; the numbers are in `data/originals/`.
- Panda's terms ban automated extraction. Don't write a collector for its site.
- Taco Bell's official nutrition page shows numbers hosted by nutritionix.com, whose
  robots.txt blocks Claude. Don't fetch it: ask the owner to copy the page in. Never
  use Taco Bell Canada's numbers.
- Hours are at asucla.ucla.edu/hours. `closed` in each file is only what we checked.

## Where things are

- `npm run dev` opens Blean at http://127.0.0.1:3100 (`/` options, `/foods` editor, `/learn` links).
- `lib/goals.mjs` lists the optional goals (carbs, fat, fiber, added sugar, saturated fat).
- `lib/planner.mjs` makes the options, `lib/classify.mjs` sorts foods into types,
  `lib/dislikes.mjs` matches dislikes, `lib/foods.mjs` reads and saves food data.
- `data/README.md` explains the data files. Changes go in `corrections.json`, added
  foods in `custom-foods.json`. Never edit `originals`, `ingredients` or `menus`.
- The food editor only works in `npm run dev`. A published site needs logins and a
  database before it can be edited there.
- `npm run collect-all` saves every date UCLA offers. It runs daily as a scheduled task.
- Run `npm test` after changing any code.

## Later ideas

- They're in `IDEAS.md`. Don't build the ones under "Later" until asked.
