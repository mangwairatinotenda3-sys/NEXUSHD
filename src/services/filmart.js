import { tmdb } from './tmdb.js';

/* Clean posters for the Watch Free films.
   Archive thumbnails are often blurry scans, so a film gets its real poster and backdrop
   when it can be found (by title and year). Without a match the page shows a title card.
   What was found is remembered on the phone. */

const KEY = 'nexushd:film-art';
const memory = new Map();
const pending = new Map();

/* A page can ask for many posters at once; only a few lookups run at the same time */
const waiting = [];
let active = 0;
const LIMIT = 3;
const schedule = (task) =>
  new Promise((resolve, reject) => {
    waiting.push({ task, resolve, reject });
    pump();
  });
function pump() {
  while (active < LIMIT && waiting.length) {
    const { task, resolve, reject } = waiting.shift();
    active += 1;
    task()
      .then(resolve, reject)
      .finally(() => {
        active -= 1;
        pump();
      });
  }
}

const stored = () => {
  try {
    return JSON.parse(window.localStorage.getItem(KEY)) || {};
  } catch {
    return {};
  }
};

const remember = (id, value) => {
  memory.set(id, value);
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ ...stored(), [id]: value }));
  } catch {
    /* storage unavailable */
  }
};

const plain = (text = '') =>
  String(text)
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/* undefined = not looked up yet, null = looked up and none found, { poster, backdrop } = found */
export function peekArt(film) {
  if (!film?.id) return null;
  if (memory.has(film.id)) return memory.get(film.id);
  const saved = stored()[film.id];
  if (saved !== undefined) {
    memory.set(film.id, saved || null);
    return saved || null;
  }
  return undefined;
}

export function getArt(film) {
  const known = peekArt(film);
  if (known !== undefined) return Promise.resolve(known);
  if (!film.title || !film.year) return Promise.resolve(null);
  if (pending.has(film.id)) return pending.get(film.id);

  const job = schedule(() => tmdb.search(film.title))
    .then((data) => {
      const hit = (data.results || []).find(
        (r) =>
          r.poster_path &&
          plain(r.title) === plain(film.title) &&
          r.release_date &&
          Math.abs(parseInt(r.release_date, 10) - film.year) <= 1
      );
      const value = hit ? { poster: hit.poster_path, backdrop: hit.backdrop_path || '' } : null;
      remember(film.id, value || 0);
      return value;
    })
    .catch(() => null) // no connection: try again next time, do not remember a miss
    .finally(() => pending.delete(film.id));
  pending.set(film.id, job);
  return job;
       }
