// Who can sign in: Google accounts that belong to UCLA, and nobody else.
import { nextCookies } from 'better-auth/next-js';

/**
 * Google says which organization runs an account in "hd". A personal Gmail has none,
 * and it can't be faked. UCLA uses ucla.edu, g.ucla.edu and other names ending in .ucla.edu.
 */
export const isUcla = (profile) => typeof profile?.hd === 'string' && /^([a-z0-9-]+\.)*ucla\.edu$/i.test(profile.hd)
  && (profile.email_verified === true || profile.email_verified === 'true');

const site = () => process.env.BETTER_AUTH_URL
  || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://127.0.0.1:3100');

export const authOptions = (pool) => ({
  appName: 'Bruin Lean',
  baseURL: site(),
  secret: process.env.BETTER_AUTH_SECRET || (process.env.NODE_ENV === 'production' ? undefined : 'practice-only-secret-for-this-computer'),
  database: pool,
  socialProviders: process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET ? {
    google: { clientId: process.env.GOOGLE_CLIENT_ID, clientSecret: process.env.GOOGLE_CLIENT_SECRET, hd: '*', prompt: 'select_account' },
  } : {},
  user: {
    // Runs for every new account and every later sign-in.
    validateUserInfo: ({ source }) => {
      if (source.method === 'oauth' && source.oauth?.providerId === 'google' && isUcla(source.oauth.profile)) return undefined;
      return { error: 'ucla_only', errorDescription: 'Please use your UCLA Google account.' };
    },
  },
  // Google's own access keys aren't needed after sign-in, so scramble them.
  account: { encryptOAuthTokens: true },
  telemetry: { enabled: false },
  plugins: [nextCookies()],
});
