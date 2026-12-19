import {
  getDetail,
  getHome,
  getTrending,
  imageUrl,
  searchCinverse,
  useMovies,
} from './cinverse.js';

export { imageUrl, useMovies };

export const tmdb = {
  trending: (page = 1) => getTrending(page, 18),
  popular: () => getHome(),
  topRated: (page = 1) => getTrending(page, 18),
  upcoming: () => getHome(),
  nowPlaying: () => getHome(),
  genres: async () => ({ genres: [] }),
  byGenre: () => getHome(),
  search: (query) => searchCinverse(query),
  details: (id) => getDetail(id),
  similar: () => getTrending(1, 18),
  tvPopular: (page = 1) => getTrending(page, 18),
  tvTopRated: () => getHome(),
  tvDetails: (id) => getDetail(id),
  tvSimilar: () => getTrending(1, 18),
  tvSeason: async () => ({ episodes: [] }),
  discover: (_kind, _params = {}, page = 1) => getTrending(page, 18),
  watchProviders: async () => ({ results: {} }),
};

// Compatibility for old files still calling tmdbRequest('/movie/123') etc.
export async function tmdbRequest(path, params = {}) {
  const clean = String(path || '').split('?')[0];
  const parts = clean.split('/').filter(Boolean);

  // /movie/:id , /tv/:id
  if ((parts[0] === 'movie' || parts[0] === 'tv') && parts[1] && !parts[2]) {
    return getDetail(parts[1]);
  }
  // /movie/:id/similar , /tv/:id/similar , recommendations
  if (parts[2] === 'similar' || parts[2] === 'recommendations') {
    return getTrending(1, 18);
  }
  // /tv/:id/season/:n
  if (parts[0] === 'tv' && parts[2] === 'season') {
    return { episodes: [] };
  }
  // /search/movie , /search/tv , /search/multi
  if (parts[0] === 'search') {
    return searchCinverse(params.query || params.q || '');
  }
  // /trending/... , /movie/popular , /tv/popular , discover, etc.
  if (
    parts[0] === 'trending' ||
    parts[0] === 'discover' ||
    parts.includes('popular') ||
    parts.includes('top_rated') ||
    parts.includes('upcoming') ||
    parts.includes('now_playing') ||
    parts.includes('on_the_air') ||
    parts.includes('airing_today')
  ) {
    return getTrending(params.page || 1, 18);
  }
  if (parts[0] === 'genre') return { genres: [] };
  if (parts.includes('watch') && parts.includes('providers')) return { results: {} };

  // Fallback so build/runtime doesn't crash on unknown old paths
  return getHome();
}

export default tmdb;
