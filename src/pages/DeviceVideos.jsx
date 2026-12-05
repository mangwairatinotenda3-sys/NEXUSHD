import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FolderOpen, Play, Search, Smartphone, Video, X } from 'lucide-react';
import Header from '../components/Header.jsx';
import EmptyState from '../components/EmptyState.jsx';
import VideoPlayer from '../components/VideoPlayer.jsx';
import useLocalStorage from '../hooks/useLocalStorage.js';
import {
  galleryAccess,
  galleryNative,
  galleryPlayUrl,
  galleryThumb,
  listGalleryVideos,
  requestGalleryAccess,
} from '../services/gallery.js';
import { openAppSettings } from '../services/permissions.js';
import { formatBytes } from '../utils/format.js';
import '../styles/device.css';

/* 1:05:09 or 4:32 from milliseconds (or seconds when seconds = true) */
function clock(value, seconds = false) {
  const total = Math.max(0, Math.round(seconds ? value : value / 1000));
  if (!total) return '';
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}

const nameOf = (file) => file.replace(/\.[a-z0-9]{2,4}$/i, '');

/* The picture of a video in the gallery. It is only asked for when it scrolls into view. */
function GalleryThumb({ id }) {
  const ref = useRef(null);
  const [src, setSrc] = useState('');

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    let off = false;
    const watcher = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          watcher.disconnect();
          galleryThumb(id).then((url) => {
            if (!off) setSrc(url);
          });
        }
      },
      { rootMargin: '300px' }
    );
    watcher.observe(el);
    return () => {
      off = true;
      watcher.disconnect();
    };
  }, [id]);

  return (
    <div className="dv-pic" ref={ref}>
      {src ? <img src={src} alt="" draggable="false" /> : <Video size={26} />}
    </div>
  );
}

function Skeleton() {
  return (
    <div className="dv-grid" aria-busy="true">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="dv-card">
          <div className="skeleton dv-pic" />
          <div className="skeleton" style={{ height: 14, width: '80%', marginTop: 10 }} />
          <div className="skeleton" style={{ height: 11, width: '45%', marginTop: 8 }} />
        </div>
      ))}
    </div>
  );
}

export default function DeviceVideos() {
  const [access, setAccess] = useState(galleryNative ? null : 'unsupported'); // null | granted | prompt | denied | unsupported
  const [videos, setVideos] = useState(null); // null = loading
  const [error, setError] = useState('');
  const [folder, setFolder] = useState('All');
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState([]); // files chosen by hand: { key, name, size, url, seconds }
  const [player, setPlayer] = useState(null); // { key, title, src }
  const [progress, setProgress] = useLocalStorage('nexushd:device-progress', {});
  const fileRef = useRef(null);
  const pickedRef = useRef([]);
  pickedRef.current = picked;

  const load = useCallback(async () => {
    setError('');
    setVideos(null);
    try {
      setVideos(await listGalleryVideos());
    } catch {
      setVideos([]);
      setError('Could not read your gallery. Try again, or choose files by hand.');
    }
  }, []);

  useEffect(() => {
    if (!galleryNative) return undefined;
    let off = false;
    galleryAccess().then((state) => {
      if (off) return;
      setAccess(state);
      if (state === 'granted') load();
    });
    return () => {
      off = true;
    };
  }, [load]);

  // picked files are only kept while this screen is open
  useEffect(
    () => () => {
      pickedRef.current.forEach((f) => URL.revokeObjectURL(f.url));
    },
    []
  );

  const allow = async () => {
    const ok = await requestGalleryAccess();
    setAccess(ok ? 'granted' : 'denied');
    if (ok) load();
  };

  const choose = (e) => {
    const files = Array.from(e.target.files || []).filter((f) => f.type.startsWith('video/') || !f.type);
    e.target.value = '';
    if (!files.length) return;
    setPicked((prev) => {
      const known = new Set(prev.map((p) => p.key));
      const fresh = files
        .map((f) => ({
          key: `file:${f.name}:${f.size}:${f.lastModified}`,
          name: nameOf(f.name),
          size: f.size,
          url: URL.createObjectURL(f),
          seconds: 0,
        }))
        .filter((f) => {
          if (known.has(f.key)) {
            URL.revokeObjectURL(f.url);
            return false;
          }
          return true;
        });
      return [...fresh, ...prev];
    });
  };

  const folders = useMemo(() => {
    const names = new Map();
    (videos || []).forEach((v) => v.folder && names.set(v.folder, (names.get(v.folder) || 0) + 1));
    return ['All', ...[...names.entries()].sort((a, b) => b[1] - a[1]).map(([n]) => n)];
  }, [videos]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (videos || []).filter(
      (v) => (folder === 'All' || v.folder === folder) && (!q || v.name.toLowerCase().includes(q))
    );
  }, [videos, folder, query]);

  const play = (key, title, src) => setPlayer({ key, title, src });

  // everything you can play, in the order it is shown: previous / next walk through it
  const queue = useMemo(
    () => [
      ...(galleryNative && access === 'granted'
        ? shown.map((v) => ({ key: `g:${v.id}`, title: nameOf(v.name), src: galleryPlayUrl(v.uri) }))
        : []),
      ...picked.map((f) => ({ key: f.key, title: f.name, src: f.url })),
    ],
    [shown, picked, access]
  );
  const at = player ? queue.findIndex((q) => q.key === player.key) : -1;
  const prevItem = at > 0 ? queue[at - 1] : null;
  const nextItem = at >= 0 && at < queue.length - 1 ? queue[at + 1] : null;

  const saveProgress = useCallback(
    (key, seconds) => setProgress((prev) => ({ ...prev, [key]: seconds })),
    [setProgress]
  );

  const chooser = (
    <>
      <input ref={fileRef} type="file" accept="video/*" multiple hidden onChange={choose} />
      <button type="button" className="dv-choose" onClick={() => fileRef.current?.click()}>
        <FolderOpen size={19} />
        <span>
          <b>Choose videos from files</b>
          <small>Pick any video on your phone to play it here</small>
        </span>
      </button>
    </>
  );

  const loadingList = galleryNative && access === 'granted' && videos === null;
  const needsAccess = galleryNative && (access === 'prompt' || access === 'denied');

  return (
    <div className="page">
      <Header title="Videos on this phone" back />

      {access === null && <Skeleton />}

      {needsAccess && (
        <div className="dv-access">
          <div className="dv-access-ic">
            <Smartphone size={30} />
          </div>
          <h2>Play the videos from your gallery</h2>
          <p>
            Allow NexusHD to see the videos on your phone. They stay on your phone: nothing is uploaded or shared.
          </p>
          {access === 'denied' ? (
            <>
              <p className="dv-note">
                Android is blocking this. Turn on "Photos and videos" for NexusHD in your phone settings.
              </p>
              <button className="btn-primary" onClick={() => openAppSettings()}>
                Open phone settings
              </button>
            </>
          ) : (
            <button className="btn-primary" onClick={allow}>
              Allow access
            </button>
          )}
        </div>
      )}

      {galleryNative && access === 'granted' && (
        <>
          <div className="dv-search">
            <Search size={18} />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search your videos"
              aria-label="Search your videos"
            />
            {query && (
              <button type="button" onClick={() => setQuery('')} aria-label="Clear">
                <X size={16} />
              </button>
            )}
          </div>

          {folders.length > 2 && (
            <div className="dv-folders" role="list">
              {folders.map((name) => (
                <button
                  key={name}
                  role="listitem"
                  className={folder === name ? 'on' : ''}
                  onClick={() => setFolder(name)}
                >
                  {name}
                </button>
              ))}
            </div>
          )}
        </>
      )}

      {loadingList && <Skeleton />}

      {galleryNative && access === 'granted' && videos !== null && (
        <>
          {error && <div className="dv-error">{error}</div>}
          {shown.length > 0 ? (
            <div className="dv-grid">
              {shown.map((v) => {
                const key = `g:${v.id}`;
                const seen = progress[key] || 0;
                const total = v.duration / 1000;
                return (
                  <button
                    key={v.id}
                    className="dv-card"
                    onClick={() => play(key, nameOf(v.name), galleryPlayUrl(v.uri))}
                  >
                    <div className="dv-pic-wrap">
                      <GalleryThumb id={v.id} />
                      {v.duration > 0 && <span className="dv-time">{clock(v.duration)}</span>}
                      <span className="dv-play">
                        <Play size={18} fill="currentColor" />
                      </span>
                      {total > 0 && seen > 5 && seen < total - 10 && (
                        <span className="dv-seen">
                          <i style={{ width: `${Math.min(100, (seen / total) * 100)}%` }} />
                        </span>
                      )}
                    </div>
                    <div className="dv-title">{nameOf(v.name)}</div>
                    <div className="dv-meta">
                      {formatBytes(v.size)}
                      {v.folder ? ` · ${v.folder}` : ''}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            !error && (
              <EmptyState
                icon={Video}
                title={query || folder !== 'All' ? 'No videos found' : 'No videos on this phone yet'}
                text={
                  query || folder !== 'All'
                    ? 'Try another search or folder.'
                    : 'Videos you record or save on your phone show up here.'
                }
              />
            )
          )}
        </>
      )}

      {(!galleryNative || access === 'granted' || needsAccess || error) && <div className="dv-pick">{chooser}</div>}

      {picked.length > 0 && (
        <>
          <div className="section-label">Chosen files</div>
          <div className="dv-grid">
            {picked.map((f) => {
              const seen = progress[f.key] || 0;
              return (
                <button key={f.key} className="dv-card" onClick={() => play(f.key, f.name, f.url)}>
                  <div className="dv-pic-wrap">
                    <div className="dv-pic">
                      <video
                        src={`${f.url}#t=1`}
                        preload="metadata"
                        muted
                        playsInline
                        onLoadedMetadata={(e) => {
                          const seconds = e.currentTarget.duration;
                          setPicked((prev) =>
                            prev.map((p) => (p.key === f.key && !p.seconds ? { ...p, seconds } : p))
                          );
                        }}
                      />
                    </div>
                    {f.seconds > 0 && <span className="dv-time">{clock(f.seconds, true)}</span>}
                    <span className="dv-play">
                      <Play size={18} fill="currentColor" />
                    </span>
                    {f.seconds > 0 && seen > 5 && seen < f.seconds - 10 && (
                      <span className="dv-seen">
                        <i style={{ width: `${Math.min(100, (seen / f.seconds) * 100)}%` }} />
                      </span>
                    )}
                  </div>
                  <div className="dv-title">{f.name}</div>
                  <div className="dv-meta">{formatBytes(f.size)}</div>
                </button>
              );
            })}
          </div>
        </>
      )}

      {player && (
        <VideoPlayer
          title={player.title}
          src={player.src}
          startAt={progress[player.key] || 0}
          onClose={() => setPlayer(null)}
          onPrev={prevItem ? () => play(prevItem.key, prevItem.title, prevItem.src) : null}
          onNext={nextItem ? () => play(nextItem.key, nextItem.title, nextItem.src) : null}
          onProgress={(s) => saveProgress(player.key, s)}
        />
      )}
    </div>
  );
                           }
