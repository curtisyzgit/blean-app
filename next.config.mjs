/** @type {import('next').NextConfig} */
export default {
  devIndicators: false, // Hides Next.js's own badge, which covered part of the phone screen.
  // Ship the food data with the site, but not the raw downloaded pages.
  outputFileTracingIncludes: {
    '/*': ['./data/menus/**/*.json', './data/originals/**/*.json', './data/ingredients/**/*.json', './data/restaurants/*.json', './data/*.json'],
  },
  outputFileTracingExcludes: { '/*': ['./data/raw/**/*'] },
};
