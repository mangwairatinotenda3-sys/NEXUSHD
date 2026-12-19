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
