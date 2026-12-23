import { auth, signInWith } from '../../../../lib/person.mjs';

// Handles the trip to Google and back.
async function handle(request) {
  if (signInWith() !== 'google') return new Response('Sign-in is not set up yet.', { status: 503 });
  return (await auth()).handler(request);
}
export { handle as GET, handle as POST };
