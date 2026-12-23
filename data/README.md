# Bruin Lean's food data

- `menus/<menu date>/<location>.json`: what a location listed that day.
- `originals/<item>/<date collected>.json`: exactly what UCLA or a restaurant published for one
  item, with its source link. **Never edit these.** If UCLA changes a number,
  the collector adds a new dated file next to the old one.
- `ingredients/<item>/<date collected>.json`: UCLA's ingredient list as printed,
  plus the allergens UCLA tagged on individual ingredients. **Never edit these.**
  Build-your-own items have none; their individual ingredients do.
- `restaurants/<name>.json`: chain restaurants with the same menu every day: which
  foods they serve, whether they take meal swipes (and where that came from), and
  dates they were listed as closed. `regional` foods are only sold at some
  locations, so they are saved but never planned.
- `custom-foods.json`: foods added on the Foods page, as first entered. Later
  changes to them go in `corrections.json` too.
- `corrections.json`: our own fixes, kept apart from the originals. The newest entry
  for a field wins, and `"reset": true` means "go back to the original". Easiest to
  change on the Foods page. Example:

  ```json
  {
    "item": "recipe-519",
    "original_file": "originals/recipe-519/2026-12-22.json",
    "field": "protein_g",
    "corrected_value": 30,
    "reason": "Why we think the published number is wrong",
    "corrected_on": "2026-12-23"
  }
  ```

- `raw/`: the downloaded web pages (only on this computer).

`null` means UCLA did not publish a value. It never means zero, and a missing
allergen list never means a food is allergen-free.
