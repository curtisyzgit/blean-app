// What's switched on, going by which keys are set up. Anything that's off is hidden everywhere.
import { claudeStatus } from './claude.mjs';
import { hasDatabase } from './db.mjs';

const googleReady = () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
/** The live site needs its own secret too. If any setting is missing, sign-in stays off instead of breaking. */
const liveReady = () => googleReady() && hasDatabase() && (process.env.NODE_ENV === 'development' || process.env.BETTER_AUTH_SECRET?.length >= 32);
/** On your own computer, before Google is set up, a pretend student can sign in. Never on the live site. */
export const practiceAllowed = () => process.env.NODE_ENV === 'development' && !googleReady();

/** 'google', 'practice' (this computer only) or null when sign-in isn't set up yet. */
export const signInWith = () => (practiceAllowed() ? 'practice' : liveReady() ? 'google' : null);

/** Signing in, saving days and the calendar. Needs the database and Google sign-in. */
export const accountsOn = () => Boolean(signInWith());
/** Typing in the box and food photos. Needs accounts and Claude. */
export const typingOn = () => accountsOn() && claudeStatus() !== 'off';
