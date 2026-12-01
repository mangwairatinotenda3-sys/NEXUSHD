import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { PushNotifications } from '@capacitor/push-notifications';
import { supabase } from '../lib/supabaseClient.js';
import { isAllowedRoute } from './links.js';
import { notificationsEnabled } from './notify.js';
import '../styles/push.css';

/* News and updates sent to your phone through Firebase. Only in the Android
   app, and only while Notifications is switched on in Settings. On the web
   this does nothing.

   Nothing personal is sent: the server only stores a random address for this
   phone (and your account id when you are signed in) so it can reach you. */

const native = Capacitor.isNativePlatform();
const CHANNEL = 'nexushd_updates';
const TOKEN_KEY = 'nexushd:push-token';
const ASKED_KEY = 'nexushd:push-asked';
const LAUNCHES_KEY = 'nexushd:launches';
const PREFS_KEY = 'nexushd:push-prefs';
const BUILD = import.meta.env.VITE_BUILD || '';

const read = (key) => {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key, value) => {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    /* storage unavailable */
  }
};

export const pushSupported = native;

/* Which kinds of movie news this phone wants: trending picks and release alerts
   (new films, and anything in My List that comes out) */
export function getPushPrefs() {
  try {
    const saved = JSON.parse(read(PREFS_KEY) || '{}');
    return { trending: saved.trending !== false, releases: saved.releases !== false };
  } catch {
    return { trending: true, releases: true };
  }
}

async function sendPrefs(token) {
  const prefs = getPushPrefs();
  try {
    await supabase.rpc('set_push_prefs', {
      p_token: token,
      p_trending: prefs.trending,
      p_releases: prefs.releases,
    });
  } catch {
    /* the server keeps the old choice until the next time */
  }
}

export async function setPushPrefs(next) {
  const prefs = { ...getPushPrefs(), ...next };
  write(PREFS_KEY, JSON.stringify(prefs));
  const token = read(TOKEN_KEY);
  if (token) await sendPrefs(token);
  return prefs;
}

let listening = false;
let synced = '';

/* Tells the server which phone this is (and who is signed in on it) */
async function syncToken(token, force = false) {
  if (!token) return;
  try {
    const { data } = await supabase.auth.getSession();
    const key = `${token}|${data?.session?.user?.id || ''}`;
    if (!force && key === synced) return;
    const { error } = await supabase.rpc('register_push_token', {
      p_token: token,
      p_platform: 'android',
      p_version: BUILD || null,
    });
    if (!error) {
      synced = key;
      await sendPrefs(token);
    }
  } catch {
    /* tries again the next time the app opens */
  }
}

/* A notification that arrives while the app is open: a small banner at the top */
function showBanner(notification) {
  const shell = document.querySelector('.app-shell');
  if (!shell) return;
  shell.querySelectorAll('.push-banner').forEach((el) => el.remove());

  const route = notification.data?.route;
  const banner = document.createElement('button');
  banner.type = 'button';
  banner.className = 'push-banner';
  const title = document.createElement('b');
  title.textContent = notification.title || 'NexusHD';
  const body = document.createElement('span');
  body.textContent = notification.body || '';
  banner.append(title, body);

  let timer = null;
  const close = () => {
    clearTimeout(timer);
    banner.classList.add('out');
    setTimeout(() => banner.remove(), 220);
  };
  banner.addEventListener('click', () => {
    if (route && isAllowedRoute(route)) window.location.hash = `#${route}`;
    close();
  });
  shell.appendChild(banner);
  timer = setTimeout(close, 6000);
}

function listen() {
  if (listening) return;
  listening = true;

  PushNotifications.createChannel({
    id: CHANNEL,
    name: 'News and updates',
    description: 'Trending films, release days and coming soon',
    importance: 3,
    visibility: 1,
  }).catch(() => {});

  PushNotifications.addListener('registration', ({ value }) => {
    write(TOKEN_KEY, value);
    syncToken(value, true);
  });

  PushNotifications.addListener('registrationError', () => {
    /* no Google services on this phone, or no connection: tries again later */
  });

  PushNotifications.addListener('pushNotificationReceived', (notification) => {
    if (notificationsEnabled()) showBanner(notification);
  });

  // Tapping a notification opens the screen it is about
  PushNotifications.addListener('pushNotificationActionPerformed', ({ notification }) => {
    const route = notification?.data?.route;
    if (route && isAllowedRoute(route)) window.location.hash = `#${route}`;
  });

  // Signing in or out on this phone updates who it belongs to
  supabase.auth.onAuthStateChange(() => {
    const token = read(TOKEN_KEY);
    if (token) syncToken(token);
  });

  // Coming back to the app: make sure this phone is still known to the server
  App.addListener('appStateChange', ({ isActive }) => {
    if (isActive) startPush();
  });
}

/* Registers this phone. Asks for permission once, from the second time the app
   is opened (or at once when it is switched on in Settings: ask = true). */
export async function startPush({ ask = false } = {}) {
  if (!native) return;
  if (!ask && !notificationsEnabled()) return;
  try {
    listen();

    let { receive } = await PushNotifications.checkPermissions();
    if (receive === 'prompt' || receive === 'prompt-with-rationale') {
      const launches = Number(read(LAUNCHES_KEY) || 0);
      if (!ask && (read(ASKED_KEY) || launches < 2)) return;
      write(ASKED_KEY, '1');
      ({ receive } = await PushNotifications.requestPermissions());
    }
    if (receive !== 'granted') return;

    await PushNotifications.register();
  } catch {
    /* push is a bonus: the app works the same without it */
  }
}

/* Switched off in Settings: the server forgets this phone */
export async function stopPush() {
  if (!native) return;
  const token = read(TOKEN_KEY);
  synced = '';
  try {
    if (token) await supabase.rpc('remove_push_token', { p_token: token });
    await PushNotifications.unregister();
  } catch {
    /* nothing to undo */
  }
  write(TOKEN_KEY, null);
}

if (native) {
  write(LAUNCHES_KEY, String(Number(read(LAUNCHES_KEY) || 0) + 1));
  startPush();
}
