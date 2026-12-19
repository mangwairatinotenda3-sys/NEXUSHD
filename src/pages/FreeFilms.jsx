import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import {
  ChevronLeft,
  Download as DownloadIcon,
  Info,
  Pause,
  Play,
  RotateCw,
  Search as SearchIcon,
  Share2,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import Header from '../components/Header.jsx';
import EmptyState from '../components/EmptyState.jsx';
import VideoPlayer from '../components/VideoPlayer.jsx';
import useLocalStorage from '../hooks/useLocalStorage.js';
import useContinue, { recordFilmProgress } from '../hooks/useContinue.js';
import useDownloads, {
  getPlayableUrl,
  pauseDownload,
  removeDownload,
  resumeDownload,
  startDownload,
} from '../services/downloadManager.js';
import {
  getDetail,
  getHome,
  getTrending,
  resolvePlayableMedia,
  searchCinverse,
} from '../services/cinverse.js';
import { formatClock, formatDuration } from '../services/archive.js';
import { formatBytes } from '../utils/format.js';
import { shareFilm } from '../services/links.js';
import { whenOnline } from '../services/connection.js';
import '../styles/free.css';
import '../styles/filmpage.css';
import '../styles/watchfree.css';

const SORTS = [
  { id: 'popular', label: 'Popular' },
  { id: 'newest', label: 'Newest' },
  { id: 'title', label: 'A–Z' },
];

const percent = (rec) => (rec.size ? Math.min(100, Math.round((rec.bytes / rec.size) * 100)) : 0);

const hueOf = (text) => {
  let h = 0;
  for (const c of String(text)) h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
};

const cleanKey = (id) => String(id).toLowerCase();

const layer = (node) => {
  const shell = typeof document !== 'undefined' ? document.querySelector('.app-shell') : null;
  return shell ? createPortal(node, shell) : node;
};

function FadeImg({ src, alt }) {
  const ref = useRef(null);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (el && el.complete && el.naturalWidth > 0) setLoaded(true);
  }, [src]);
  return (
    <img
      ref={ref}
      src={src}
      alt={alt}
      loading="lazy"
      className={loaded ? 'loaded' : ''}
      onLoad={() => setLoaded(true)}
    />
  );
}

function TitleCard({ film }) {
  const h = hueOf(film.title);
  return (
    <div
      className="free-titlecard"
      style={{ background: `linear-gradient(160deg, hsl(${h} 50% 26%), hsl(${(h + 40) % 360} 55% 9%))` }}
    >
      <span>{film.title}</span>
      {film.genres?.[0]?.name && <small>{film.genres[0].name}</small>}
    </div>
  );
}

function Poster({ film }) {
  const src = film.poster || film.poster_path;
  if (src) return <FadeImg src={src} alt={film.title} />;
  return <TitleCard film={film} />;
}

function FilmCard({ film, downloaded, index, onOpen }) {
  const sub = [film.genres?.[0]?.name || '', film.seconds ? formatDuration(film.seconds) : '']
    .filter(Boolean)
    .join(' · ');
  return (
    <button
      className="free-card"
      style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}
      onClick={() => onOpen(film)}
    >
      <div className="free-thumb">
        <Poster film={film} />
        <span className="free-badge">{downloaded ? 'DOWNLOADED' : 'FREE'}</span>
        {film.hd && <span className="free-hd">HD</span>}
      </div>
      <div className="free-title">{film.title}</div>
      {sub && <div className="free-sub">{sub}</div>}
    </button>
  );
}

function SkeletonCards({ count }) {
  return Array.from({ length: count }).map((_, i) => (
    <div key={i}>
      <div className="skeleton free-thumb-sk" />
      <div className="skeleton" style={{ height: 14, width: '75%', marginTop: 10 }} />
      <div className="skeleton" style={{ height: 12, width: '45%', marginTop: 8 }} />
    </div>
  ));
}

function RailSkeleton() {
  return (
    <section className="free-row" aria-hidden="true">
      <div className="skeleton" style={{ height: 20, width: 160, margin: '22px 20px 12px' }} />
      <div className="free-rail">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="free-card">
            <div className="skeleton free-thumb-sk" />
            <div className="skeleton" style={{ height: 14, width: '75%', marginTop: 10 }} />
            <div className="skeleton" style={{ height: 12, width: '45%', marginTop: 8 }} />
          </div>
        ))}
      </div>
    </section>
  );
}

function Rail({ title, films, dlMap, onOpen }) {
  if (!films.length) return null;
  return (
    <section className="free-row">
      <h2 className="free-heading">{title}</h2>
      <div className="free-rail">
        {films.map((f, i) => (
          <FilmCard
            key={f.id}
            film={f}
            index={i}
            downloaded={dlMap.get(f.id)?.status === 'completed'}
            onOpen={onOpen}
          />
        ))}
      </div>
    </section>
  );
}

export default function FreeFilms() {
  const [featured, setFeatured] = useState([]);
  const [featuredLoading, setFeaturedLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [term, setTerm] = useState('');
  const [sort, setSort] = useState('popular');
  const [results, setResults] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [selected, setSelected] = useState(null);
  const [details, setDetails] = useState(null);
  const [detailsError, setDetailsError] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [player, setPlayer] = useState(null);
  const [toast, setToast] = useState('');
  const [progress, setProgress] = useLocalStorage('nexushd:free-progress', {});
  const continueItems = useContinue();
  const [searchParams, setSearchParams] = useSearchParams();
  const handledPlay = useRef(false);
  const { items: downloads, supported } = useDownloads();
  const sentinelRef = useRef(null);
  const selectedRef = useRef(null);
  const keyRef = useRef('');
  const toastTimer = useRef(null);
  selectedRef.current = selected;
  keyRef.current = `${term}|${sort}`;
  useEffect(() => () => clearTimeout(toastTimer.current), []);
  const showToast = (message) => {
    setToast(message);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 3000);
  };
  useEffect(() => {
    let off = false;
    getHome().then((data) => { if (!off) setFeatured(data.results || []); }).catch(() => {}).finally(() => { if (!off) setFeaturedLoading(false); });
    return () => { off = true; };
  }, []);
  useEffect(() => {
    const t = setTimeout(() => setTerm(query.trim()), 400);
    return () => clearTimeout(t);
  }, [query]);
  useEffect(() => {
    let cancelled = false;
    setLoading(true); setError(false);
    const job = term ? searchCinverse(term) : getTrending(1, 18);
    job.then((data) => {
      if (cancelled) return;
      setResults(data.results || []); setPage(1); setHasMore(Boolean(!term && data.hasMore)); setLoading(false);
    }).catch(() => {
      if (cancelled) return;
      setError(true); setResults([]); setHasMore(false); setLoading(false);
    });
    return () => { cancelled = true; };
  }, [term, sort, retry]);
  const loadMore = useCallback(() => {
    if (loadingMore || loading || !hasMore || term) return;
    const forKey = `${term}|${sort}`;
    setLoadingMore(true);
    getTrending(page + 1, 18).then((data) => {
      if (keyRef.current !== forKey) return;
      setResults((prev) => { const seen = new Set(prev.map((f) => f.id)); return [...prev, ...(data.results || []).filter((f) => !seen.has(f.id))]; });
      setPage((p) => p + 1); setHasMore(Boolean(data.hasMore));
    }).catch(() => setHasMore(false)).finally(() => setLoadingMore(false));
  }, [loadingMore, loading, hasMore, term, sort, page]);
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return undefined;
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && loadMore(), { root: document.querySelector('.app-content'), rootMargin: '300px' });
    observer.observe(el);
    return () => observer.disconnect();
  }, [loadMore, results.length]);
  const dlMap = useMemo(() => new Map(downloads.map((d) => [d.id, d])), [downloads]);
  const searching = term.length > 0;
  const sortedResults = useMemo(() => {
    const copy = [...results];
    if (sort === 'title') copy.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    else if (sort === 'newest') copy.sort((a, b) => String(b.release_date || '').localeCompare(String(a.release_date || '')));
    return copy;
  }, [results, sort]);
  const saveProgress = useCallback((id, seconds) => setProgress((prev) => ({ ...prev, [id]: seconds })), [setProgress]);
  const open = async (entry) => {
    setExpanded(false); setSelected(entry); setDetailsError(false); setDetails(null);
    try {
      const [detail, media] = await Promise.all([getDetail(entry.id), resolvePlayableMedia(entry.id, 0, 0, 720)]);
      if (selectedRef.current?.id === entry.id) setDetails({ ...detail, description: detail.overview || '', src: media.src, subs: media.subs });
    } catch { if (selectedRef.current?.id === entry.id) setDetailsError(true); }
  };
  const play = async (film) => {
    setSelected(null);
    if (player?.offline && player.src) URL.revokeObjectURL(player.src);
    const rec = dlMap.get(film.id);
    if (rec && rec.status === 'completed') {
      setPlayer({ film, src: null, loading: true, offline: true, subtitles: rec.subs || [] });
      try { const url = await getPlayableUrl(film.id); setPlayer({ film, src: url, loading: false, offline: true, subtitles: rec.subs || [] }); }
      catch { setPlayer({ film, src: null, loading: false, offline: true, subtitles: [] }); }
    } else {
      whenOnline(() => setPlayer({ film, src: film.src, loading: false, offline: false, subtitles: film.subs || [] }));
    }
  };
  const playParam = searchParams.get('play');
  const playRef = useRef(play);
  playRef.current = play;
  useEffect(() => {
    if (!playParam || handledPlay.current) return;
    handledPlay.current = true;
    setSearchParams({}, { replace: true });
    const saved = continueItems.find((c) => c.id === playParam);
    const entry = { id: playParam, title: saved?.title || playParam };
    const local = dlMap.get(playParam);
    if (local && local.status === 'completed') { playRef.current({ ...entry, title: local.title, src: local.src, subs: local.subs || [] }); return; }
    setPlayer({ film: entry, src: null, loading: true, offline: false, subtitles: [] });
    Promise.all([getDetail(playParam), resolvePlayableMedia(playParam, 0, 0, 720)])
      .then(([detail, media]) => playRef.current({ ...detail, src: media.src, subs: media.subs }))
      .catch(() => { setPlayer(null); showToast("Couldn't open that film. Check your connection and try again."); });
  }, [playParam]);
  const queue = useMemo(() => {
    if (!player) return null;
    const lists = [featured, sortedResults];
    return lists.find((list) => list.some((f) => cleanKey(f.id) === cleanKey(player.film.id))) || null;
  }, [player, featured, sortedResults]);
  const playEntry = async (entry) => {
    const local = dlMap.get(entry.id);
    if (local && local.status === 'completed') { play(entry); return; }
    if (player?.offline && player.src) URL.revokeObjectURL(player.src);
    setPlayer({ film: entry, src: null, loading: true, offline: false, subtitles: [] });
    try {
      const [detail, media] = await Promise.all([getDetail(entry.id), resolvePlayableMedia(entry.id, 0, 0, 720)]);
      play({ ...detail, src: media.src, subs: media.subs });
    } catch { setPlayer(null); showToast("Couldn't open that film. Check your connection and try again."); }
  };
  const at = queue ? queue.findIndex((f) => cleanKey(f.id) === cleanKey(player.film.id)) : -1;
  const prevFilm = at > 0 ? queue[at - 1] : null;
  const nextFilm = at >= 0 && at < queue.length - 1 ? queue[at + 1] : null;
  const share = async (film) => {
    const result = await shareFilm(film);
    if (result === 'copied') showToast('Link copied');
    else if (result === 'failed') showToast("Couldn't share this film");
  };
  const closePlayer = () => { if (player?.offline && player.src) URL.revokeObjectURL(player.src); setPlayer(null); };
  const rec = selected ? dlMap.get(selected.id) : null;
  const resumeAt = selected ? progress[selected.id] || 0 : 0;
  const longText = (details?.overview || details?.description || '').length > 200;
  const noResults = !featuredLoading && !loading && !error && sortedResults.length === 0 && featured.length === 0;
  return (
    <div className="page">
      <Header title="Watch Free" back />
      <div className="free-note"><Info size={18} style={{ flexShrink: 0, marginTop: 1 }} /><span>Movies and shows streamed via a third-party API provider. Please respect copyright rules in your country.</span></div>
      <label className="search-field" style={{ margin: '0 20px 12px' }}>
        <SearchIcon size={20} />
        <input type="text" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search movies and shows" enterKeyHint="search" autoComplete="off" autoCorrect="off" spellCheck={false} />
        {query && <button type="button" onClick={() => setQuery('')} aria-label="Clear search"><X size={15} /></button>}
      </label>
      {!searching && featuredLoading && featured.length === 0 && <RailSkeleton />}
      {!searching && featured.length > 0 && <Rail title="Featured" films={featured} dlMap={dlMap} onOpen={open} />}
      {(loading || sortedResults.length > 0 || error) && <h2 className="free-heading">{searching ? 'Search results' : 'Trending'}</h2>}
      {(loading || sortedResults.length > 0 || error) && (
        <div className="lib-chips" role="tablist">
          {SORTS.map((s) => <button key={s.id} role="tab" aria-selected={sort === s.id} className={`lib-chip ${sort === s.id ? 'on' : ''}`} onClick={() => setSort(s.id)}>{s.label}</button>)}
        </div>
      )}
      {error ? (
        <div className="free-error"><WifiOff size={20} /><span>Couldn't load titles.</span><button className="link-btn" onClick={() => setRetry((n) => n + 1)}>Try again</button></div>
      ) : loading ? (
        <div className="free-grid"><SkeletonCards count={6} /></div>
      ) : (sortedResults.length > 0 && (
        <div className="free-grid">{sortedResults.map((f, i) => <FilmCard key={f.id} film={f} index={i} downloaded={dlMap.get(f.id)?.status === 'completed'} onOpen={open} />)}</div>
      ))}
      {hasMore && !loading && <div ref={sentinelRef} className="sentinel" />}
      {loadingMore && <div className="free-grid" style={{ marginTop: 18 }}><SkeletonCards count={2} /></div>}
      {noResults && <EmptyState icon={SearchIcon} title="No films found" text={term ? `Nothing matched "${term}". Try another title.` : 'No films are available right now.'} />}
      {selected && layer(
        <div className="sheet-backdrop film-page" onClick={() => setSelected(null)}>
          <div className="fp" onClick={(e) => e.stopPropagation()}>
            <div className="fp-scroll">
              <div className="fp-hero">
                <div className="fp-hero-bg sharp">{(selected.backdrop_path || selected.poster) && <FadeImg src={selected.backdrop_path || selected.poster} alt="" />}</div>
                <div className="fp-hero-fade" />
                <button className="fp-round fp-back" onClick={() => setSelected(null)} aria-label="Back"><ChevronLeft size={24} /></button>
                <button className="fp-round fp-share" onClick={() => share(selected)} aria-label="Share"><Share2 size={20} /></button>
                <div className="fp-poster"><Poster film={selected} /></div>
              </div>
              <div className="fp-body">
                <h1 className="fp-title">{selected.title}</h1>
                <div className="fp-meta">{[selected.genres?.[0]?.name || '', details?.seconds ? formatDuration(details.seconds) : '', selected.release_date ? selected.release_date.slice(0, 4) : ''].filter(Boolean).join(' · ')}</div>
                <div className="fp-chips">
                  <span className="fp-chip">{rec?.status === 'completed' ? 'DOWNLOADED' : 'STREAM'}</span>
                  {details?.subs?.length > 0 && <span className="fp-chip">CC</span>}
                  {details?.sizeBytes > 0 && <span className="fp-chip">{formatBytes(details.sizeBytes)}</span>}
                </div>
                {!details && !detailsError && <div style={{ marginTop: 18 }}><div className="skeleton" style={{ height: 14 }} /><div className="skeleton" style={{ height: 14, marginTop: 8 }} /><div className="skeleton" style={{ height: 14, width: '60%', marginTop: 8 }} /></div>}
                {detailsError && <p className="fp-rights">Couldn't load this film's details.</p>}
                {(details?.overview || details?.description) && (<><p className={`fp-desc ${longText && !expanded ? 'clamp' : ''}`}>{details.overview || details.description}</p>{longText && <button className="d-more" onClick={() => setExpanded(!expanded)}>{expanded ? 'Show less' : 'Read more'}</button>}</>)}
                {details && resumeAt > 10 && <button className="btn-secondary fp-wide" onClick={() => { saveProgress(selected.id, 0); recordFilmProgress(details, 0); play(details); }}>Start from the beginning</button>}
                {rec?.status === 'completed' && <button className="btn-secondary fp-wide" onClick={() => removeDownload(rec.id)}><Trash2 size={16} /> Remove download · {formatBytes(rec.size)}</button>}
                <p className="fp-rights">Streamed from a third-party API provider. Make sure this title is lawful to watch where you live.</p>
              </div>
            </div>
            <div className="fp-bar">
              {!details && !detailsError && <div className="fp-bar-row"><div className="skeleton fp-play" style={{ height: 50, borderRadius: 14 }} /><div className="skeleton fp-secondary" style={{ height: 50, borderRadius: 14 }} /></div>}
              {details && rec && rec.status !== 'completed' && (
                <div className="fp-dl">
                  <div className="fp-dl-row"><span>{rec.status === 'error' ? rec.error : rec.status === 'paused' ? `Paused · ${percent(rec)}%` : `Downloading · ${percent(rec)}%`}</span><span>{formatBytes(rec.bytes)}{rec.size ? ` of ${formatBytes(rec.size)}` : ''}</span></div>
                  <div className="fp-progress"><span style={{ width: `${percent(rec)}%` }} /></div>
                </div>
              )}
              {details && (
                <div className="fp-bar-row">
                  <button className="btn-primary fp-play" disabled={!details.src} onClick={() => play(details)}><Play size={18} fill="currentColor" />{rec?.status === 'completed' ? 'Play offline' : resumeAt > 10 ? `Resume ${formatClock(resumeAt)}` : 'Play'}</button>
                  {supported && details.src && !rec && <button className="btn-secondary fp-secondary" onClick={() => { startDownload(details); showToast('Downloading. It carries on if you reopen NexusHD.'); }}><DownloadIcon size={18} /> Download</button>}
                  {rec && rec.status === 'downloading' && <button className="btn-secondary fp-secondary" onClick={() => pauseDownload(rec.id)}><Pause size={16} /> Pause</button>}
                  {rec && (rec.status === 'paused' || rec.status === 'error') && <button className="btn-secondary fp-secondary" onClick={() => resumeDownload(rec.id)}><RotateCw size={16} /> {rec.status === 'error' ? 'Try again' : 'Resume'}</button>}
                  {rec && rec.status !== 'completed' && <button className="btn-secondary fp-cancel" onClick={() => removeDownload(rec.id)} aria-label="Cancel download"><X size={18} /></button>}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {player && <VideoPlayer title={player.film.title} src={player.src} loading={player.loading} startAt={progress[player.film.id] || 0} subtitles={player.subtitles || []} onClose={closePlayer} {...(queue ? { onPrev: prevFilm ? () => playEntry(prevFilm) : null, onNext: nextFilm ? () => playEntry(nextFilm) : null } : {})} onProgress={(s) => { saveProgress(player.film.id, s); recordFilmProgress(player.film, s); }} />}
      {toast && layer(<div className="toast" style={{ bottom: 'calc(var(--safe-bottom) + 24px)' }}>{toast}</div>)}
    </div>
  );
}
