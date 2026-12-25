# B Lean

B Lean is a mobile-first website that plans a full day of eating at UCLA to hit a
calorie and protein target. It gives 3 different options for the day based on
food preferences, which meals the user is having, and where each one is (the Hill or
Ackerman), with swap buttons on each item. On screen, say "options", not "plans". Students can optionally upload photos of their food
to help improve accuracy.

The name on screen is always "B Lean". It was "Bruin Lean" until December 25, 2026, when the owner took "Bruin" out, so never bring that back.
Real UCLA places such as Bruin Plate keep their names. The folder, the GitHub project, the web address and names inside
the code still say `blean`, its short form. Leave those alone.

**The main selling point is the Claude box:** one text box where a user can say anything,
and Claude makes really good options for their day from it. Design everything else to support it.

## Where things stand (December 25, 2026)

**Live at blean.vercel.app, from `main`:** everything, including the Claude box, food photos, UCLA sign-in, limits and calendar.
Pushing to `main` changes the live site. The keys are in Vercel for Production only, so preview copies have no accounts or typing.
The database is `blean-db` (Neon, free plan). Google sign-in is a published Google Cloud project, first named "Bruin Lean".
On December 25, 2026 the owner's UCLA account signed in and a real message gave correct options. A photo from the owner's
iPhone worked too, judged by Opus. Sonnet judges them now and hasn't been tried on a real one. This computer has no keys, so it still runs in practice mode.

**Left, for the owner:**
- Write the words for `app/story.jsx`.
- Paste in Taco Bell's official nutrition page, so its foods can be added.
- Before sharing widely, ask UCLA Dining and Panda about using their numbers.

**Left, for Claude:**
- Check that the first automatic menu update worked on January 4, 2027, when winter break ends and the full menus return.
  The owner knows the live menus run out during the break, so don't bring it up.
- Merge to `main` only when the owner says so. That changes the live site. The one exception is the daily menu update.

## Rules

- Use Next.js, to be deployed on Vercel.
- Use normal code, not AI, for calorie math.
- For every food, store the original published numbers, the source link, and any
  correction separately. Never overwrite the original.

- For every meal at Panda Express or Taco Bell, show "No meal swipes".

## Design

The owner picked all of this and cares a lot about it. Look at real screens, on a phone and a computer, before calling
any change done, and ask about new design choices.

- **Look: "orange sunrise".** A sky that blends UCLA blue `#2774AE`, pale blue and white in OKLCH, with eased
  steps and light grain. A curved white horizon, with a painted orange rising behind it like the sun. Real pictures, not icons.
- **Logo:** a bear walking on a gold curve, like the horizon (`Logo` in `app/icons.jsx`). White on blue, UCLA blue on white, and the
  curve is always gold `#FFD100`. `app/icon.svg`, `app/apple-icon.png` and `app/opengraph-image.jpg` have it too, so change them together.
- **Type:** Pathway Extreme for headings, Work Sans for text, Azeret Mono for labels and main buttons. Headings stay small, except food names on the options page.
- **No boxes or thin lines around things.** See-through borders, blue-tinted shadows, lots of space, one strong gold button
  at a time. Button words never wrap.
- **Motion:** smooth, with a few big moments: the sunrise, the calorie and protein digits popping in, the gooey plus menu, and
  fruit gliding between pages. Never under 24 frames a second, and everything still works with "reduce motion" on.
- **Headline:** one of the lines in `HEADLINES` (`app/words.js`), picked at random per visit, and it never changes while someone is
  looking. The owner approved each one, so ask before adding more. In the Claude box, the suggestions are what blur and change.
- **Home page:** goal, meals, diet and day live inside the text box. The only calorie and protein numbers before there are options
  are the two small goal sliders on the white horizon (`app/sliders.jsx`), which always match Goal in the box. They stay quieter than the box.
  An empty box shows options right away with no sign-in. A typed message goes straight to UCLA sign-in, then carries on by itself.
- **Options page:** food is the star. Big food names in the order you'd eat them, meals on the left (above, on a phone), and
  small totals on one line. Options have short, true names like "Big lunch", written by `lib/names.mjs`, never by Claude.
  The third is called "Try something new": a normal option with a small nudge to smaller places and less common dishes (`findFresh` in `lib/planner.mjs`).
- **Time of day:** for today, breakfast counts as eaten from 11 a.m. and lunch from 4 p.m., with the usual calories (`eatenByNow` in
  `lib/request.mjs`). Removing the tag, or asking for that meal, brings it back. Keep this simple.
- **Sharing:** "Share this day" on the options page offers two things, a link or a photo. "Share my month" on the calendar makes a photo
  with a painted orange for every day saved, once there are two. The owner picked it over a weekly one. All of them show calories, protein, carbs and fat, never goals. A friend opens the link without signing in, and
  "Fit to my goal" there stays quiet. The owner asked for that.
- **Header:** one full-width bar. Clear at the very top, frosted white once you scroll.
- **Pictures:** free-to-use files only, credited at `/credits` with their license. Ask before downloading any.
- The words under the home page (`app/story.jsx`) are placeholders until the owner writes their own.

## The Claude box and photos

- Claude only fills in a fixed form (`lib/box.mjs`, `lib/photos.mjs`). Our code checks it,
  does all the math and writes every sentence on screen. Never show Claude's own words.
- Only signed-in UCLA Google accounts can use them. Menus, settings, options and swaps are open to everyone.
- Limits are in `lib/settings.mjs`: 10 a day per person (messages and photos together), $2 a day
  and $25 a month for the whole site. Don't raise them without asking.
- When the Claude account is out of credit, the box says "piss off yo" (`SAY.credit` in `lib/tags.mjs`). The owner chose those words.
- Photos are never saved, only the numbers. Messages are never saved either.
- UCLA lists meat by raw weight. Meat served by the piece uses UCLA's number; only plain meat scooped after
  cooking (diced, shredded, sliced, shrimp) counts 25% higher (`lib/estimates.mjs`). Photos from 5 or more people can
  replace that. Always show the published number next to our estimate.
- Sonnet reads messages and judges photos (`MODEL_FOR` in `lib/settings.mjs`). On December 25, 2026 Haiku was tried on the live
  site for messages. It rejects our form (error 400), and with a smaller form it took 10 seconds or, without thinking, made up
  wishes. This computer has no key, so send a real message on the live site after changing the model or `FORM`.
- Keys live only in Vercel's settings or `.env.local`. Setup steps are in `SETUP.md`.
- `lib/ready.mjs` decides what's switched on. Without the database, Google and secret keys, nothing about accounts shows. Without
  those and the Claude key, there's no typing or photos, just the settings. Everything returns by itself once the keys are added
  and the site is redeployed. Never show a feature that can't work.
- To check the site without keys, run `npm run build`, then start `blean-built` from `.claude/launch.json` (port 3101).
- On this computer, without keys, it run in practice mode: pretend sign-in, pretend Claude, and a
  database in `.data/`.
- After changing the rules or form Claude gets, run `npm run compare-models -- --spend`. It costs money, so ask first.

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

- `npm run dev` opens B Lean at http://127.0.0.1:3100: `/` box and options, `/calendar` saved days and account,
  `/numbers` guides ("Know your numbers"), `/foods` list and editor, `/privacy`, `/credits`.
- Home page: `app/planner.jsx` runs it, `app/box.jsx` is the text box, `app/panels.jsx` its settings, `app/option.jsx` the
  results, `app/scene.jsx` and `app/sky.js` the sky, `app/story.jsx` what's below.
- `app/numbers/topics.js` has every guide's words and links. Styles are in `app/globals.css` (shared), `app/home.css` and `app/pages.css`.
- `lib/share.mjs` writes and reads share links (`/d/<date>/<code>`, shown by `app/d/`). The whole day is in the link and nothing is saved. Never change
  a code in `PLACE_CODES`, or old links break. `app/share.jsx` is the sheet and `app/picture.js` paints the photos on the person's own device.
- `lib/days.mjs` saves days to the calendar and adds them up again from the menu, never from what the browser sends.
- `app/proof.js` is Vercel's bot check. It only covers requests that use Claude, and never blocks one if it can't load.
- Every choice, from the box, a tag, settings or a photo, becomes one request (`lib/request.mjs`). `app/actions.js` handles them.
- `lib/tastes.mjs` says what each craving means, `lib/tags.mjs` has the tags, questions and fixed messages.
- `lib/limits.mjs` counts uses and money, `lib/person.mjs` handles sign-in, `lib/db.mjs` is the database.
- `lib/goals.mjs` lists the optional goals (carbs, fat, fiber, added sugar, saturated fat).
- `lib/planner.mjs` makes the options, `lib/classify.mjs` sorts foods into types,
  `lib/dislikes.mjs` matches dislikes, `lib/foods.mjs` reads and saves food data.
- `data/README.md` explains the data files. Changes go in `corrections.json`, added
  foods in `custom-foods.json`. Never edit `originals`, `ingredients` or `menus`.
- The food editor only works in `npm run dev`. Signing in on the live site doesn't unlock it.
- `npm run collect-all` saves every date UCLA offers. From January 4, 2027, GitHub runs it every night
  (`.github/workflows/menus.yml`), checks the result with `scripts/check-update.mjs` and saves it to `main`, which updates the
  live site. It needs no Mac. If it fails, GitHub emails the owner. Pull before working, since `main` gets new menus daily.
- Run `npm test` after changing any code.

## Later ideas

- They're in `IDEAS.md`. Don't build the ones under "Later" until asked.
