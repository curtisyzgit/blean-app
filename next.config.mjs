/** @type {import('next').NextConfig} */
export default {
  devIndicators: false, // Hides Next.js's own badge, which covered part of the phone screen.
  // Ship the food data with the site, but not the raw downloaded pages.
  outputFileTracingIncludes: {
    '/*': ['./data/menus/**/*.json', './data/originals/**/*.json', './data/ingredients/**/*.json', './data/restaurants/*.json', './data/*.json'],
  },
  outputFileTracingExcludes: { '/*': ['./data/raw/**/*', './.data/**/*'] },
  serverExternalPackages: ['@electric-sql/pglite', 'pg'],
  // The old names of two pages still work.
  redirects: async () => [{ source: '/learn', destination: '/numbers', permanent: true }, { source: '/account', destination: '/calendar', permanent: true }],
  // Basic protections: no other site can show Bruin Lean inside a hidden frame, and so on.
  headers: async () => [{ source: '/:path*', headers: [
    { key: 'X-Frame-Options', value: 'DENY' }, { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' }, { key: 'Permissions-Policy', value: 'geolocation=(), microphone=()' },
  ] }],
};
