import { Capacitor, registerPlugin } from '@capacitor/core';

/* Keeps downloads going when you leave the app. In the Android app a small
   native service ("DownloadService") shows a "Downloading" notification with
   progress. While that notification is up, Android keeps NexusHD running, so
   the downloads carry on with the screen off or while you use other apps. It
   goes away by itself when the last download stops. On the web this does
   nothing. */

const Service = Capacitor.isNativePlatform() ? registerPlugin('DownloadService') : null;

const STOP_AFTER = 4000;
const UPDATE_EVERY = 1500;

let running = false;
let lastAt = 0;
let lastKey = '';
let stopTimer = null;

const speedText = (bytesPerSecond) =>
  bytesPerSecond > 0 ? ` · ${(bytesPerSecond / (1024 * 1024)).toFixed(1)} MB/s` : '';

/* Called every time the list of downloads changes */
export function syncDownloadService(items) {
  if (!Service) return;
  const active = items.filter((i) => i.status === 'downloading');

  if (!active.length) {
    // wait a moment: one film finishing as the next one begins must not flicker
    if (running && !stopTimer) {
      stopTimer = setTimeout(() => {
        stopTimer = null;
        running = false;
        lastKey = '';
        Service.stop().catch(() => {});
      }, STOP_AFTER);
    }
    return;
  }

  clearTimeout(stopTimer);
  stopTimer = null;

  let bytes = 0;
  let size = 0;
  let speed = 0;
  active.forEach((i) => {
    bytes += i.bytes || 0;
    size += i.size || 0;
    speed += i.speed || 0;
  });
  const percent = size > 0 ? Math.min(99, Math.floor((bytes / size) * 100)) : -1;
  const title = active.length === 1 ? active[0].title : `${active.length} films downloading`;
  const text = percent >= 0 ? `${percent}%${speedText(speed)}` : 'Starting…';
  const key = `${title}|${percent}`;

  const now = Date.now();
  if (running && (key === lastKey || now - lastAt < UPDATE_EVERY)) return;
  lastKey = key;
  lastAt = now;

  const payload = { title, text, progress: percent };
  if (!running) {
    running = true;
    Service.start(payload).catch(() => {
      running = false;
    });
  } else {
    Service.update(payload).catch(() => {});
  }
}
