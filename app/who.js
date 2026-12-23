import { cache } from 'react';
import { usesLeft } from '../lib/limits.mjs';
import { getPerson } from '../lib/person.mjs';
import { loadProfile } from '../lib/profile.mjs';

/** Who is signed in, looked up once per visit. If the database has trouble, everything else still works. */
export const whoIsHere = cache(async () => {
  try {
    const person = await getPerson();
    if (!person) return { signedIn: false };
    const [left, profile] = await Promise.all([usesLeft(person.code), loadProfile(person.id)]);
    return { signedIn: true, id: person.id, name: person.name, email: person.email, left, profile };
  } catch (err) {
    console.error('Could not check who is signed in:', err.message);
    return { signedIn: false };
  }
});
