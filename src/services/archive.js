/* Watch Free: films hosted on the Internet Archive.
   - FREE_FILMS is a hand-picked list. Only add a film after opening its
     archive.org page and confirming it is public domain or openly licensed.
     The id is the last part of the address: archive.org/details/<id>
   - MODERN_FILMS and SILENT_FILMS are found by title on the Archive when the page
     opens, and only shown if the Archive item carries an open licence (Creative
     Commons or public domain). A title that cannot be found or checked is skipped.
   - searchFreeFilms() browses more titles, but only ones the uploader has
     tagged with a Public Domain or CC0 licence.
   - row / genre / order decide where a film sits on the Watch Free page. */

import { pickSubtitles } from './subtitles.js';

export const FREE_FILMS = [
  {
    id: 'Nosferatu1922',
    row: 'cult',
    genre: 'Horror',
    order: 10,
    title: 'Nosferatu',
    year: 1922,
    rights: 'Public domain (published in 1922)',
  },
  {
    id: 'TheGeneral1926',
    row: 'comedy',
    genre: 'Comedy',
    order: 11,
    title: 'The General',
    year: 1926,
    rights: 'Public domain in the United States (published in 1926)',
  },
  {
    id: 'HisGirlFriday-1940',
    row: 'comedy',
    genre: 'Comedy',
    order: 12,
    title: 'His Girl Friday',
    year: 1940,
    rights: 'Public domain in the United States (copyright not renewed)',
  },
  {
    id: 'plan-9-from-outer-space',
    row: 'cult',
    genre: 'Sci-Fi',
    order: 13,
    title: 'Plan 9 from Outer Space',
    year: 1959,
    rights: 'Marked CC0 (public domain dedication) on the Internet Archive',
  },
  {
    id: 'CarnivalOfSoulsVideoQualityUpgrade',
    row: 'cult',
    genre: 'Horror',
    order: 14,
    title: 'Carnival of Souls',
    year: 1962,
    rights: 'Public domain in the United States only (released without a copyright notice)',
  },
  {
    id: 'Charade19631280x696',
    row: 'comedy',
    genre: 'Thriller',
    order: 15,
    title: 'Charade',
    year: 1963,
    rights:
      'Public domain in the United States (defective copyright notice); the music score may still be protected',
  },
  {
    id: 'Night.Of.The.Living.Dead_1080p',
    row: 'cult',
    genre: 'Horror',
    order: 16,
    title: 'Night of the Living Dead',
    year: 1968,
    rights: 'Public domain in the United States (released without a copyright notice)',
  },
];

/* Films by Blender and other open studios, released under Creative Commons licences.
   They are found by title, so no id is guessed. creatorHint prefers the original upload.
   span is the real running time in seconds (shortest, longest), used to tell the film
   from trailers, extras and other cuts. */
export const MODERN_FILMS = [
  { key: 'sintel', title: 'Sintel', match: 'sintel', year: 2010, genre: 'Fantasy', creatorHint: 'blender', order: 1, span: [600, 1000] },
  { key: 'tears-of-steel', title: 'Tears of Steel', match: 'tears of steel', year: 2012, genre: 'Sci-Fi', creatorHint: 'blender', order: 2, span: [500, 900] },
  { key: 'big-buck-bunny', title: 'Big Buck Bunny', match: 'big buck bunny', year: 2008, genre: 'Animation', creatorHint: 'blender', order: 3, span: [450, 760] },
  { key: 'cosmos-laundromat', title: 'Cosmos Laundromat', match: 'cosmos laundromat', year: 2015, genre: 'Animation', creatorHint: 'blender', order: 4, span: [500, 900] },
  { key: 'elephants-dream', title: 'Elephants Dream', match: 'elephants dream', year: 2006, genre: 'Animation', creatorHint: 'blender', order: 5, span: [500, 800] },
  { key: 'sita', title: 'Sita Sings the Blues', match: 'sita sings the blues', year: 2008, genre: 'Musical', creatorHint: 'paley', order: 6, span: [4000, 6500] },
].map((f) => ({
  ...f,
  row: 'modern',
  modern: true,
  rights: 'Creative Commons licence. Credit the creators when you share it.',
}));

export const SILENT_FILMS = [
  {
    key: 'metropolis',
    title: 'Metropolis',
    match: 'metropolis',
    year: 1927,
    strictYear: true,
    span: [4000, 10000],
    genre: 'Sci-Fi',
    row: 'silent',
    order: 1,
    rights: 'Public domain in the United States (published in 1927)',
  },
];

const OPEN_LICENSE = /creativecommons\.org|publicdomain/i;
const NON_COMMERCIAL = /\/by-nc/i;
export const isOpenLicense = (url) =>
  typeof url === 'string' && OPEN_LICENSE.test(url) && !NON_COMMERCIAL.test(url);

/* "Post War Inventions (1945)" -> "Post War Inventions": the year is shown on the film page, not on cards */
export const cleanTitle = (title = '') =>
  String(title)
    .replace(/\s*[([]\s*(1[89]|20)\d{2}\s*[)\]]\s*$/, '')
    .replace(/\s+[-–]\s*(1[89]|20)\d{2}\s*$/, '')
    .trim();

const yearIn = (title = '') => {
  const m = /(?:^|[\s([-])((?:1[89]|20)\d{2})\s*[)\]]?\s*$/.exec(String(title));
  return m ? parseInt(m[1], 10) : null;
};

const cache = new Map();

export const archiveThumb = (id) =>
  `https://archive.org/services/img/${encodeURIComponent(id)}`;

export const archivePage = (id) => `https://archive.org/details/${encodeURIComponent(id)}`;

export function fileUrl(id, name) {
  const path = name.split('/').map(encodeURIComponent).join('/');
  return `https://archive.org/download/${encodeURIComponent(id)}/${path}`;
}

export function stripHtml(html = '') {
  const text = new DOMParser().parseFromString(String(html), 'text/html').body.textContent || '';
  return text.replace(/\s+/g, ' ').trim();
}

export function formatDuration(seconds) {
  if (!seconds) return '';
  const h = Math.floor(seconds / 3600);
  const m = Math.round((seconds % 3600) / 60);
  return h ? `${h}h ${m}m` : `${m}m`;
}

export function formatClock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

/* Lists the playable video files of an item, best first.
   - skips trailers, samples and previews
   - keeps only the longest version (the full film)
   - prefers the browser-friendly files the Archive makes itself
     (derivatives) over the uploader's original file
   - then the smallest file, so playback starts quickly on mobile data
   The player tries the next file if one fails. */
const SKIP = /trailer|sample|preview|promo|teaser|_thumb|\.thumbs/i;

export function pickVideos(files = []) {
  const playable = files.filter(
    (f) =>
      /\.(mp4|m4v|webm|ogv)$/i.test(f.name) &&
      !SKIP.test(f.name) &&
      Number(f.size) > 2 * 1024 * 1024
  );
  const longest = Math.max(0, ...playable.map((f) => Number(f.length) || 0));
  const full = longest
    ? playable.filter((f) => (Number(f.length) || 0) >= longest * 0.9)
    : playable;
  const rank = (f) => {
    const type = /\.(mp4|m4v)$/i.test(f.name) ? 0 : 1;
    const derived = f.source === 'derivative' ? 0 : 1;
    return [type, derived, Number(f.size)];
  };
  return full.sort((x, y) => {
    const a = rank(x);
    const b = rank(y);
    return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
  });
}

/* Other files to try if the first one does not play: src -> [urls] */
const alternates = new Map();
export const alternatesFor = (src) => alternates.get(src) || [];

const firstValue = (v) => (Array.isArray(v) ? v[0] : v);

export async function loadFilm(entry) {
  if (cache.has(entry.id)) return cache.get(entry.id);

  const res = await fetch(`https://archive.org/metadata/${encodeURIComponent(entry.id)}`);
  if (!res.ok) throw new Error('Could not load film');
  const data = await res.json();
  if (!data.metadata || !data.files || data.is_dark) throw new Error('Film not available');

  const m = data.metadata;
  const videos = pickVideos(data.files);
  const file = videos[0] || null;
  const description = Array.isArray(m.description) ? m.description.join(' ') : m.description || '';

  const height = Number(file?.height) || 0;
  const film = {
    ...entry,
    title: cleanTitle(entry.title),
    year: entry.year || yearIn(entry.title) || null,
    height,
    hd: height >= 720,
    mp4: file ? /\.(mp4|m4v)$/i.test(file.name) : false,
    description: stripHtml(description).slice(0, 700),
    creator: firstValue(m.creator) || entry.creator || '',
    licenseUrl: firstValue(m.licenseurl) || '',
    seconds: file?.length ? Math.round(Number(file.length)) : 0,
    sizeBytes: file ? Number(file.size) : 0,
    src: file ? fileUrl(entry.id, file.name) : null,
    subs: pickSubtitles(data.files, (name) => fileUrl(entry.id, name)),
  };
  if (film.src) {
    alternates.set(
      film.src,
      videos.slice(1, 5).map((v) => fileUrl(entry.id, v.name))
    );
  }
  cache.set(entry.id, film);
  return film;
}

const BAD_TITLE = /trailer|making of|behind the|soundtrack|\bclip\b|review|teaser|scene/i;

/* Finds a film by title and checks that the Archive item carries an open licence. */
export async function findCurated(entry) {
  const key = `found:${entry.key}`;
  if (cache.has(key)) return cache.get(key);

  const words = entry.match.split(/\s+/).filter(Boolean);
  const license = entry.modern
    ? 'licenseurl:(*creativecommons.org* OR *publicdomain*)'
    : 'licenseurl:(*publicdomain*)';
  const params = new URLSearchParams();
  params.set(
    'q',
    [`title:(${words.join(' AND ')})`, 'mediatype:movies', license, 'NOT subject:(adult OR erotic OR xxx)'].join(' AND ')
  );
  ['identifier', 'title', 'year', 'date', 'creator', 'licenseurl'].forEach((f) => params.append('fl[]', f));
  params.append('sort[]', 'downloads desc');
  params.set('rows', '14');
  params.set('output', 'json');

  const res = await fetch(`https://archive.org/advancedsearch.php?${params}`);
  if (!res.ok) throw new Error('Search failed');
  const docs = (await res.json()).response?.docs || [];

  const good = docs.filter((d) => {
    const title = String(firstValue(d.title) || '').toLowerCase();
    if (!title.includes(entry.match) || BAD_TITLE.test(title)) return false;
    if (!isOpenLicense(firstValue(d.licenseurl))) return false;
    if (entry.strictYear) {
      const year = parseInt(firstValue(d.date) || firstValue(d.year), 10);
      if (year !== entry.year) return false;
    }
    return true;
  });
  if (good.length === 0) throw new Error('Not found');

  // Look at the best few matches and keep the one that is really the film:
  // the right length, an mp4 the phone can play, and the original creator.
  const looked = await Promise.all(
    good.slice(0, 5).map((d, rank) =>
      loadFilm({ ...entry, id: d.identifier, creator: firstValue(d.creator) || '' })
        .then((film) => ({ film, rank, doc: d }))
        .catch(() => null)
    )
  );
  const [lo, hi] = entry.span || [0, Infinity];
  const scored = looked
    .filter((x) => x && x.film.src)
    .map((x) => {
      let score = 0;
      if (x.film.seconds >= lo && x.film.seconds <= hi) score += 4;
      else if (x.film.seconds > 0) score -= 4;
      if (x.film.mp4) score += 2;
      if (
        entry.creatorHint &&
        String(firstValue(x.doc.creator) || '').toLowerCase().includes(entry.creatorHint)
      )
        score += 1;
      return { ...x, score: score - x.rank * 0.1 };
    })
    .sort((a, b) => b.score - a.score);
  if (!scored.length || (entry.span && scored[0].score < 0)) throw new Error('No playable file');

  const film = scored[0].film;
  cache.set(key, film);
  return film;
}

const SORTS = {
  popular: 'downloads desc',
  newest: 'date desc',
  title: 'titleSorter asc',
};

const hasPublicDomainTag = (value) =>
  (Array.isArray(value) ? value : [value]).some(
    (v) => typeof v === 'string' && v.toLowerCase().includes('publicdomain')
  );

/* Finds more films. Only items tagged Public Domain or CC0 are returned. */
export async function searchFreeFilms({
  term = '',
  sort = 'popular',
  page = 1,
  rows = 24,
  anyCollection = false,
} = {}) {
  const words = term
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 6);

  const parts = ['mediatype:movies', 'licenseurl:(*publicdomain*)'];
  if (!anyCollection) parts.push('collection:feature_films');
  if (words.length) parts.push(`title:(${words.map((w) => `${w}*`).join(' AND ')})`);
  parts.push('NOT subject:(adult OR erotic OR xxx)');

  const params = new URLSearchParams();
  params.set('q', parts.join(' AND '));
  ['identifier', 'title', 'year', 'date', 'creator', 'licenseurl'].forEach((f) =>
    params.append('fl[]', f)
  );
  params.append('sort[]', SORTS[sort] || SORTS.popular);
  params.set('rows', String(rows));
  params.set('page', String(page));
  params.set('output', 'json');

  const res = await fetch(`https://archive.org/advancedsearch.php?${params}`);
  if (!res.ok) throw new Error('Search failed');
  const data = await res.json();
  const docs = data.response?.docs || [];
  const total = data.response?.numFound || 0;

  const films = docs
    .filter((d) => hasPublicDomainTag(d.licenseurl))
    .map((d) => {
      const date = firstValue(d.date) || firstValue(d.year) || '';
      return {
        id: d.identifier,
        title: cleanTitle(String(firstValue(d.title) || d.identifier)),
        year: parseInt(date, 10) || yearIn(String(firstValue(d.title) || '')) || null,
        creator: firstValue(d.creator) || '',
        rights: 'Tagged as public domain or CC0 by the uploader on the Internet Archive',
        discovered: true,
      };
    });

  return { films, hasMore: page * rows < total };
}
