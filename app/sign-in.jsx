'use client';

import { useState } from 'react';
import { createAuthClient } from 'better-auth/react';
import { startPractice } from './actions';

const client = createAuthClient();

/**
 * Goes straight to Google, with no extra step. Returns true when you're signed in already
 * (the pretend sign-in on this computer) and false when the page is leaving for Google.
 */
export async function signIn(way, back = '/') {
  if (way === 'practice') { await startPractice(); return true; }
  const { error } = await client.signIn.social({ provider: 'google', callbackURL: back, errorCallbackURL: back });
  if (error) throw new Error(error.message);
  return false;
}

export function SignInButton({ way, back = '/', className = 'cta', children = 'Sign in with UCLA' }) {
  const [state, setState] = useState(null); // 'busy' | 'failed'
  if (!way) return null;
  async function go() {
    setState('busy');
    try {
      if (await signIn(way, back)) setState(null);
    } catch { setState('failed'); }
  }
  return <button type="button" className={className} onClick={go} disabled={state === 'busy'}><span>{state === 'busy' ? 'One moment' : state === 'failed' ? 'Try again' : children}</span></button>;
}
