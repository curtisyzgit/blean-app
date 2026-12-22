# Blean ideas

Curtis's ideas, saved December 22, 2026. The small ones are built. The big
ones wait until Curtis asks for them.

## The main feature (not built yet)

### The Claude box
**This is Blean's main selling point.** One little text box where you can say anything:
a craving, how your day looks, how you feel, what you already ate. Claude makes your
options from it, and they have to be really good and clearly made for *your* day, not
three random mixes. Everything else in the app supports this box.

How it should work:
- Claude reads the message and works out what you want, such as "something spicy",
  "light lunch, big dinner" or "only 10 minutes at Ackerman".
- Normal code still does all the calorie math, using the saved published numbers.
- Each option says in a few words why it fits what you said.

Needed first:
- A Claude API key (a paid account) with a spending limit. The key goes in Vercel's
  settings, never in the code or on GitHub.
- A limit on how often each visitor can use it, so nobody can run up the bill.

## Built (December 22, 2026)

- [x] **Options instead of plans.** Show different options for reaching a goal, not "plans".
- [x] **Choose your meals.** Breakfast: yes or no. Snack: yes or no. For every meal
      you're having, choose the Hill or Ackerman.
- [x] **More things to watch (optional).** Carbs, fat, fiber, added sugar and saturated fat.
- [x] **Info page.** Good links for working out maintenance calories, protein and the
      other numbers, so people can set better personal goals.

## Later (big)

### Food photos
Optional, but suggested. Take a photo of your food and Blean:
1. estimates the calories separately from what the website says,
2. weighs that estimate against your past info and the website's numbers,
3. updates its own calorie count.

Things to work out:
- It needs an AI service that can read photos, which costs money per photo.
- It needs accounts and a database to remember each person's past info.
- The published number, the photo estimate and the final number must be stored
  separately. The original is never overwritten. The weighing is normal code, not AI.

**Curtis's theory to test:** all meats may be listed about 25% too low in calories and
protein, because of something about uncooked weighing.
- Not proven yet, so Blean doesn't change any numbers because of it.
- Why it could happen: meat loses water when it cooks, so 4 oz raw becomes roughly 3 oz
  cooked. If a "4 oz" number is for raw meat but you're served 4 oz cooked, the listed
  number is too low. If UCLA already uses cooked weights, there's nothing to fix.
- How to test it: ask UCLA Dining whether serving sizes are raw or cooked, and weigh a
  few servings on a food scale.

### New look and feel
Make the whole app easier and more fun to use, step by step.

### Try something new
An option to try food you haven't had before.
