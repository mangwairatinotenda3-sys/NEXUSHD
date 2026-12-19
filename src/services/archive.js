import { getDetail, getTrending, resolvePlayableMedia, searchCinverse } from './cinverse.js';

export const FREE_FILMS = [];
export const MODERN_FILMS = [];
export const SILENT_FILMS = [];

export const isOpenLicense = () => true;

export const cleanTitle = (title = '') => String(title).trim();

export const archiveThumb = (item) => {
  if (item && typeof item === 'object') return item.poster || item.cover?.url || '';
  return '';
};

export const archivePage = () => null;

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

export const alternatesFor = () => [];

export async function loadFilm(entry) {
  const id = typeof entry === 'string' ? entry : entry.id;
  const detail = await getDetail(id);
  const media = await resolvePlayableMedia(id, 0, 0, 720);
  return {
    ...detail,
    description: detail.overview || '',
    src: media.src,
    subs: media.subs,
  };
}

export async function findCurated(entry) {
  return loadFilm(entry);
}

export async function searchFreeFilms({ term = '', page = 1, rows = 18 } = {}) {
  if (term && term.trim()) {
    const data = await searchCinverse(term.trim());
    return { films: data.results || [], hasMore: false };
  }
  const data = await getTrending(page, rows);
  return { films: data.results || [], hasMore: Boolean(data.hasMore) };
}
