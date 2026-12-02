import { Capacitor, registerPlugin } from '@capacitor/core';
import { App } from '@capacitor/app';
import { PushNotifications } from '@capacitor/push-notifications';

/* What the Android app is allowed to do. NexusHD only asks for what it needs:
   Notifications (movie alerts and download progress). No camera, location,
   contacts or microphone. On the web this does nothing. */

const native = Capacitor.isNativePlatform();
const AppSettings = native ? registerPlugin('AppSettings') : null;

export const permissionsSupported = native;

const simple = (value) => (value === 'granted' ? 'granted' : value === 'denied' ? 'denied' : 'prompt');

/* 'granted' | 'denied' | 'prompt' (never asked) | 'unsupported' (web) */
export async function notificationStatus() {
  if (!native) return 'unsupported';
  try {
    const { receive } = await PushNotifications.checkPermissions();
    return simple(receive);
  } catch {
    return 'prompt';
  }
}

/* Shows Android's "Allow notifications?" question. Android only asks once or twice;
   after that the person has to switch it on in the phone's settings. */
export async function requestNotifications() {
  if (!native) return 'unsupported';
  try {
    const { receive } = await PushNotifications.requestPermissions();
    return simple(receive);
  } catch {
    return 'denied';
  }
}

export const openNotificationSettings = () =>
  AppSettings ? AppSettings.openNotifications().then(() => true, () => false) : Promise.resolve(false);

export const openAppSettings = () =>
  AppSettings ? AppSettings.openApp().then(() => true, () => false) : Promise.resolve(false);

/* Calls back when the person comes back to the app (maybe after changing a permission) */
export function onReturn(fn) {
  if (!native) return () => {};
  let handle = null;
  let off = false;
  App.addListener('appStateChange', ({ isActive }) => {
    if (isActive) fn();
  }).then((h) => {
    if (off) h.remove();
    else handle = h;
  });
  return () => {
    off = true;
    if (handle) handle.remove();
  };
}
