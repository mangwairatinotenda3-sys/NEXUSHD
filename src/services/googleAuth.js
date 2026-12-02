import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { supabase } from '../lib/supabaseClient.js';

/* Sign in with Google.

   The web app sends you to Google and Google sends you back to the site with a
   one-time code. The Android app opens Google in the phone's own browser (Google
   does not allow sign-in inside an app's web view) and comes back through the
   nexushd://auth link. Either way the code is swapped for a session here.

   NexusHD never sees a Google password. */

const native = Capacitor.isNativePlatform();

export const APP_REDIRECT = 'nexushd://auth';
const EVENT = 'nexushd:google';

// GitHub Pages lives at /NEXUSHD/, NOT at the root.
// If we send Google back to the root, we get 404 with ?code=...
// So hard-code the correct return URL for GitHub Pages.
const webRedirect = () => {
  if (typeof window !== 'undefined' && window.location.hostname.includes('github.io')) {
    return 'https://mangwairatinotenda3-sys.github.io/NEXUSHD/';
  }
  return `${window.location.origin}${import.meta.env.BASE_URL || '/'}`;
};

let lastError = '';
let started = false;
let completing = false;

const emit = (status, message = '') =>
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { status, message } }));

/* status: 'working' | 'idle' | 'error' */
export const onGoogleStatus = (fn) => {
  const handler = (e) => fn(e.detail);
  window.addEventListener(EVENT, handler);
  return () => window.removeEventListener(EVENT, handler);
};

/* An error from a sign-in that finished before the screen was there. Read once. */
export const takeGoogleError = () => {
  const text = lastError;
  lastError = '';
  return text;
};

const explain = (code, description) => {
  const text = `${code} ${description}`.toLowerCase();
  if (text.includes('access_denied') || text.includes('cancel')) return '';
  if (text.includes('database error') || text.includes('saving new user'))
    return 'We could not create your account. Please try again in a moment.';
  if (text.includes('provider is not enabled') || text.includes('unsupported provider'))
    return 'Google sign-in is not switched on yet.';
  if (text.includes('redirect')) return 'Google sign-in is not finished being set up.';
  return 'Google sign-in did not finish. Please try again.';
};

/* Swaps the code in a link like nexushd://auth?code=… for a session */
async function finish(link) {
  completing = true;
  emit('working');
  try {
    const url = new URL(String(link));
    const hash = new URLSearchParams(url.hash.replace(/^#/, ''));
    const code = url.searchParams.get('code');
    const failure =
      url.searchParams.get('error') ||
      url.searchParams.get('error_code') ||
      hash.get('error') ||
      hash.get('error_code') ||
      '';
    const description =
      url.searchParams.get('error_description') || hash.get('error_description') || '';

    if (failure) {
      const message = explain(failure, description);
      lastError = message;
      emit(message ? 'error' : 'idle', message);
      return;
    }
    if (!code) {
      emit('idle');
      return;
    }
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      const message = explain('', error.message);
      lastError = message || 'Google sign-in did not finish. Please try again.';
      emit('error', lastError);
      return;
    }
    emit('idle');
  } catch {
    lastError = 'Google sign-in did not finish. Please try again.';
    emit('error', lastError);
  } finally {
    completing = false;
    started = false;
    if (native) Browser.close().catch(() => {});
  }
}

/* On the web, Google sends you back to the site with ?code=… in the address.
   This runs before the app starts, so the person is already signed in when the
   Profile screen appears. */
function readWebCallback() {
  if (native || typeof window === 'undefined') return Promise.resolve();
  const url = new URL(window.location.href);
  const hash = new URLSearchParams(window.location.hash.replace(/^#\/?/, ''));
  const found =
    url.searchParams.has('code') ||
    url.searchParams.has('error') ||
    url.searchParams.has('error_code') ||
    hash.has('error') ||
    hash.has('error_code');
  if (!found) return Promise.resolve();

  const link = window.location.href;
  ['code', 'error', 'error_code', 'error_description', 'state'].forEach((k) => url.searchParams.delete(k));
  const query = url.searchParams.toString();
  window.history.replaceState(null, '', `${url.pathname}${query ? `?${query}` : ''}#/profile`);
  return finish(link);
}

/* The sign-in is finished (or failed) before the app decides who is signed in */
export const googleReady = readWebCallback();

if (native) {
  App.addListener('appUrlOpen', ({ url }) => {
    if (url && url.startsWith(APP_REDIRECT)) finish(url);
  });
  App.getLaunchUrl()
    .then((launch) => launch?.url?.startsWith(APP_REDIRECT) && finish(launch.url))
    .catch(() => {});

  // Coming back from the browser without finishing (the person closed it): stop waiting
  App.addListener('appStateChange', ({ isActive }) => {
    if (!isActive || !started) return;
    setTimeout(() => {
      if (started && !completing) {
        started = false;
        emit('idle');
      }
    }, 1800);
  });
}

/* Starts the sign-in. Returns an error, or null when Google has been opened. */
export async function signInWithGoogle() {
  try {
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: native ? APP_REDIRECT : webRedirect(),
        skipBrowserRedirect: native,
        // always offer the account picker, so a different account can be chosen
        queryParams: { prompt: 'select_account' },
      },
    });
    if (error) return error;
    if (native) {
      if (!data?.url) return new Error('Google sign-in is not available');
      started = true;
      emit('working');
      await Browser.open({ url: data.url });
    }
    return null;
  } catch (e) {
    started = false;
    return e instanceof Error ? e : new Error('Google sign-in failed');
  }
   }
