import { useCallback, useEffect, useRef, useState } from 'react';
import { isOnline, subscribeConnection } from './connection.js';

const BASE_URL = 'https://stream.cinverse.com.ng/api/v1';
const CACHE_MS = 5 * 60 * 1000;
const cache = new Map();

const getApiKey = () =>
  (typeof import.meta !== 'undefined' && import.meta.env?.CINVERSE_API_KEY) ||
  (typeof process !== 'undefined' && process.env?.CINVERSE_API_KEY) ||
  '';

async function cinverseRequest(path) {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error('Missing CINVERSE_API_KEY environment variable');
  }

  const url = `${BASE_URL}${path}`;
  const hit = cache.get(url);
  if (hit && Date.now() - hit.time < CACHE_MS) return hit.data;

  if (!isOnline()) {
    if (hit) return hit.data;
    throw new Error('No internet connection');
  }

  const res = await fetch(url, {
    headers: {
      'X-Api-Key': apiKey,
    },
  });

  if (!res.ok) {
    throw new Error(`Cinverse request failed (${res.status})`);
  }

  const data = await res.json();
  cache.set(url, { data, time: Date.now() });
  return data;
}

export function mapCinverseMovie(item) {
  if (!item) return null;
  const id = item.subjectId ?? item.id ?? '';
  const title = item.title ?? item.name ?? 'Untitled';
  const poster = item.cover?.url ?? item.poster ?? item.poster_path ?? '';
  const overview = item.description ?? item.overview ?? '';
  const isTv =
    item.subjectType === 2 ||
    item.type === 'tv' ||
    item.type === 'series' ||
    item.media_type === 'tv';
  const releaseDate =
    item.releaseDate ??
    item.release_date ??
    (item.year ? `${item.year}-01-01` : '');

  const genres = Array.isArray(item.genres)
    ? item.genres.map((g, i) => (typeof g === 'string' ? { id: i + 1, name: g } : g))
    : typeof item.genre === 'string' && item.genre
      ? item.genre
          .split(',')
          .map((g, i) => ({ id: i + 1, name: g.trim() }))
          .filter((g) => g.name)
      : [];

  return {
    ...item,
    id,
    subjectId: id,
    title,
    poster,
    overview,
    poster_path: poster,
    backdrop_path: item.backdrop?.url ?? item.cover?.url ?? poster,
    release_date: releaseDate,
    vote_average: Number(item.imdbRatingValue ?? item.rating ?? item.vote_average ?? 0) || 0,
    media_type: isTv ? 'tv' : 'movie',
    genres,
    genre_ids: Array.isArray(item.genre_ids) ? item.genre_ids : [],
  };
}

export function extractList(payload) {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.items)) return payload.items;
  if (Array.isArray(payload?.results)) return payload.results;
  if (Array.isArray(payload?.subjectList)) return payload.subjectList;
  if (Array.isArray(payload?.data?.items)) return payload.data.items;
  if (Array.isArray(payload?.data?.results)) return payload.data.results;
  if (Array.isArray(payload?.data?.subjectList)) return payload.data.subjectList;
  if (Array.isArray(payload?.data?.operatingList)) {
    return payload.data.operatingList.flatMap((op) => op.subjects || op.items || []);
  }
  if (Array.isArray(payload?.operatingList)) {
    return payload.operatingList.flatMap((op) => op.subjects || op.items || []);
  }
  return [];
}

export async function getHome() {
  const res = await cinverseRequest('/home');
  const root = res?.data ?? res;
  const list = extractList(res).map(mapCinverseMovie).filter(Boolean);
  const sections = {};

  if (root && typeof root === 'object' && !Array.isArray(root)) {
    for (const [key, val] of Object.entries(root)) {
      if (Array.isArray(val)) {
        sections[key] = val.map(mapCinverseMovie).filter(Boolean);
      }
    }
  }

  return { results: list, sections, raw: root };
}

export async function getTrending(page = 1, perPage = 18) {
  const params = new URLSearchParams({
    page: String(page),
    perPage: String(perPage),
  });
  const res = await cinverseRequest(`/trending?${params.toString()}`);
  const results = extractList(res).map(mapCinverseMovie).filter(Boolean);
  const totalPages = Number(res?.data?.pager?.totalPage ?? res?.total_pages ?? (results.length >= perPage ? page + 1 : page));
  return { results, total_pages: totalPages, hasMore: results.length >= perPage };
}

export async function searchCinverse(query) {
  if (!query || !String(query).trim()) return { results: [] };
  const params = new URLSearchParams({ q: String(query).trim() });
  const res = await cinverseRequest(`/search?${params.toString()}`);
  const results = extractList(res).map(mapCinverseMovie).filter(Boolean);
  return { results };
}

export async function getDetail(subjectId) {
  const res = await cinverseRequest(`/detail/${encodeURIComponent(subjectId)}`);
  const raw = res?.data?.subject ?? res?.data ?? res?.subject ?? res;
  const mapped = mapCinverseMovie(raw);
  const resource = res?.data?.resource ?? res?.resource ?? raw?.resource;
  const seasons = Array.isArray(resource?.seasons)
    ? resource.seasons.map((s) => ({
        ...s,
        season_number: s.se ?? s.season_number ?? 1,
        episode_count: s.maxEp ?? s.episode_count ?? 0,
      }))
    : mapped?.seasons || [];
  return {
    ...mapped,
    seasons,
    number_of_seasons: seasons.length || mapped?.number_of_seasons || 0,
  };
}

export async function getSources(subjectId, se = 0, ep = 0) {
  return cinverseRequest(
    `/sources/${encodeURIComponent(subjectId)}/${encodeURIComponent(se)}/${encodeURIComponent(ep)}`
  );
}

export async function getStream(subjectId, se = 0, ep = 0, resolution = 720) {
  const params = new URLSearchParams({ resolution: String(resolution) });
  return cinverseRequest(
    `/stream/${encodeURIComponent(subjectId)}/${encodeURIComponent(se)}/${encodeURIComponent(ep)}?${params.toString()}`
  );
}

export async function getSubtitles(subjectId, se = 0, ep = 0) {
  return cinverseRequest(
    `/subtitles/${encodeURIComponent(subjectId)}/${encodeURIComponent(se)}/${encodeURIComponent(ep)}`
  );
}

export function extractStreamUrl(payload) {
  if (!payload) return null;
  if (typeof payload === 'string') return payload;
  const d = payload.data ?? payload;
  if (typeof d === 'string') return d;
  if (d?.url) return d.url;
  if (d?.streamUrl) return d.streamUrl;
  if (d?.src) return d.src;
  const list = d?.streams || d?.sources || d?.downloads || (Array.isArray(d) ? d : []);
  if (Array.isArray(list) && list.length > 0) {
    const best = list.find((s) => Number(s.resolution) === 720) || list[0];
    return best?.url || best?.streamUrl || best?.src || null;
  }
  return null;
}

export function extractSubtitles(payload) {
  const raw = payload?.data?.captions ?? payload?.data ?? payload?.subtitles ?? payload?.captions ?? payload;
  if (!Array.isArray(raw)) return [];
  return raw
    .map((s) => ({
      url: s.url || s.src || '',
      src: s.url || s.src || '',
      label: s.lanName || s.label || s.lan || s.lang || 'Subtitles',
      lang: s.lan || s.lang || 'en',
    }))
    .filter((s) => s.url);
}

export async function resolvePlayableMedia(subjectId, se = 0, ep = 0, resolution = 720) {
  let src = null;
  try {
    const streamRes = await getStream(subjectId, se, ep, resolution);
    src = extractStreamUrl(streamRes);
  } catch {
    src = null;
  }
  if (!src) {
    try {
      const sourcesRes = await getSources(subjectId, se, ep);
      src = extractStreamUrl(sourcesRes);
    } catch {
      src = null;
    }
  }
  let subs = [];
  try {
    const subRes = await getSubtitles(subjectId, se, ep);
    subs = extractSubtitles(subRes);
  } catch {
    subs = [];
  }
  return { src, subs };
}

export function imageUrl(path) {
  if (!path) return null;
  return String(path);
}

export function useMovies(fetcher, deps = []) {
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const [tick, setTick] = useState(0);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const offlineLoad = useRef(false);

  useEffect(() => {
    let cancelled = false;
    setState({ data: null, loading: true, error: null });
    Promise.resolve()
      .then(() => fetcherRef.current())
      .then((data) => {
        if (cancelled) return;
        offlineLoad.current = !isOnline();
        setState({ data, loading: false, error: null });
      })
      .catch((error) => {
        if (cancelled) return;
        offlineLoad.current = true;
        setState({ data: null, loading: false, error });
      });
    return () => {
      cancelled = true;
    };
  }, [...deps, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);

  useEffect(
    () =>
      subscribeConnection(() => {
        if (isOnline() && offlineLoad.current) {
          offlineLoad.current = false;
          setTick((t) => t + 1);
        }
      }),
    []
  );

  return { ...state, reload };
}
