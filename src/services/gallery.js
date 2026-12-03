import { Capacitor, registerPlugin } from '@capacitor/core';

/* The phone's gallery.
   - Save a downloaded film into the phone's Movies folder (Movies > NexusHD), so it also
     shows up in the Gallery and other video apps.
   - List the videos on the phone so they can be played in NexusHD.
   In the Android app this uses a small native plugin ("Gallery"). On the web, saving
   downloads the file through the browser and the phone's videos are picked from files. */

const native = Capacitor.isNativePlatform();
const Gallery = native ? registerPlugin('Gallery') : null;

export const galleryNative = native;

const SAVED_KEY = 'nexushd:gallery-saved';
const SLICE = 1536 * 1024; // how much of the film goes across to the phone at a time

const readSaved = () => {
  try {
    return JSON.parse(window.localStorage.getItem(SAVED_KEY)) || {};
  } catch {
    return {};
  }
};

export const wasSaved = (id) => Boolean(readSaved()[id]);

export function markSaved(id) {
  try {
    window.localStorage.setItem(SAVED_KEY, JSON.stringify({ ...readSaved(), [id]: Date.now() }));
  } catch {
    /* storage unavailable */
  }
}

/* A file name the phone accepts: "Nosferatu (1922).mp4" */
export function galleryFileName(title, year) {
  const clean = String(title || 'NexusHD video')
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '')
    .slice(0, 80);
  return `${clean || 'NexusHD video'}${year ? ` (${year})` : ''}.mp4`;
}

const toBase64 = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result);
      resolve(text.slice(text.indexOf(',') + 1));
    };
    reader.onerror = () => reject(reader.error || new Error('Could not read the film'));
    reader.readAsDataURL(blob);
  });

const aborted = () => {
  const error = new Error('Cancelled');
  error.name = 'AbortError';
  return error;
};

/* Saves the film into Movies/NexusHD. onProgress gets a number from 0 to 1. */
export async function saveToGallery(blob, name, { onProgress, signal } = {}) {
  if (!Gallery) return saveThroughBrowser(blob, name);
  const { id } = await Gallery.saveBegin({ name, mime: blob.type || 'video/mp4' });
  try {
    for (let at = 0; at < blob.size; at += SLICE) {
      if (signal?.aborted) throw aborted();
      const data = await toBase64(blob.slice(at, at + SLICE));
      await Gallery.saveAppend({ id, data });
      onProgress?.(Math.min(1, (at + SLICE) / blob.size));
    }
    if (signal?.aborted) throw aborted();
    await Gallery.saveFinish({ id });
  } catch (error) {
    await Gallery.saveAbort({ id }).catch(() => {});
    throw error;
  }
}

/* In a browser the file goes to the Downloads folder of the device */
export function saveThroughBrowser(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/* ---------- Videos on the phone ---------- */

/* 'granted' | 'prompt' | 'unsupported' (web) */
export async function galleryAccess() {
  if (!Gallery) return 'unsupported';
  try {
    const { granted } = await Gallery.hasAccess();
    return granted ? 'granted' : 'prompt';
  } catch {
    return 'prompt';
  }
}

/* Shows Android's "Allow NexusHD to access photos and videos?" question */
export async function requestGalleryAccess() {
  if (!Gallery) return false;
  try {
    const { granted } = await Gallery.requestAccess();
    return Boolean(granted);
  } catch {
    return false;
  }
}

/* [{ id, uri, name, duration (ms), size (bytes), added (s), width, height, folder }] newest first */
export async function listGalleryVideos() {
  if (!Gallery) return [];
  const { items } = await Gallery.list({ limit: 800 });
  return (items || []).filter((v) => v.uri);
}

/* An address the video player can open for a video in the gallery */
export function galleryPlayUrl(uri) {
  if (uri.startsWith('content://')) {
    return `${window.location.origin}/_capacitor_content_/${uri.slice('content://'.length)}`;
  }
  return Capacitor.convertFileSrc(uri);
}

// pictures are asked for a few at a time, and remembered
const pictures = new Map();
const waiting = [];
let busy = 0;

function pump() {
  while (busy < 3 && waiting.length) {
    const job = waiting.shift();
    busy += 1;
    Gallery.thumbnail({ id: job.id })
      .then(({ data }) => job.resolve(`data:image/jpeg;base64,${data}`))
      .catch(() => job.resolve(''))
      .finally(() => {
        busy -= 1;
        pump();
      });
  }
}

/* A small picture of the video, or '' when the phone has none */
export function galleryThumb(id) {
  if (!Gallery) return Promise.resolve('');
  if (!pictures.has(id)) {
    pictures.set(
      id,
      new Promise((resolve) => {
        waiting.push({ id, resolve });
        pump();
      })
    );
  }
  return pictures.get(id);
}
