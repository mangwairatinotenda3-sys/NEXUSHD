import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronRight,
  Download,
  FolderDown,
  MoreVertical,
  Pause,
  Play,
  RotateCw,
  Smartphone,
  Trash2,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import BrandMark from '../components/BrandMark.jsx';
import EmptyState from '../components/EmptyState.jsx';
import MovieRow from '../components/MovieRow.jsx';
import VideoPlayer from '../components/VideoPlayer.jsx';
import useLocalStorage from '../hooks/useLocalStorage.js';
import useDownloads, {
  clearDownloads,
  getPlayableUrl,
  getStorageInfo,
  pauseDownload,
  removeCompleted,
  removeDownload,
  resumeDownload,
} from '../services/downloadManager.js';
import useNetwork, { setWifiOnly } from '../services/network.js';
import { getHome, getTrending, useMovies } from '../services/cinverse.js';
import { formatDuration } from '../services/archive.js';
import { formatBytes } from '../utils/format.js';
import {
  galleryFileName,
  galleryNative,
  markSaved,
  saveToGallery,
  wasSaved,
} from '../services/gallery.js';
import '../styles/library.css';
import '../styles/downloads.css';
import '../styles/device.css';

const percent = (rec) => (rec.size ? Math.min(100, Math.round((rec.bytes / rec.size) * 100)) : 0);
const formatSpeed = (bytesPerSecond) => `${formatBytes(bytesPerSecond)}/s`;

function formatLeft(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '';
  if (seconds < 60) return `${Math.max(1, Math.round(seconds))}s left`;
  if (seconds < 3600) return `${Math.round(seconds / 60)} min left`;
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.round((seconds % 3600) / 60);
  return `${hours} h ${minutes} min left`;
}

function stateOf(d) {
  if (d.status === 'downloading') return { id: 'live', label: 'Downloading' };
  if (d.status === 'error') return { id: 'error', label: 'Failed' };
  if (d.waitingWifi) return { id: 'wifi', label: 'Waiting for Wi-Fi' };
  return { id: 'paused', label: 'Paused' };
}

function actionOf(d) {
  if (d.status === 'downloading') return { id: 'pause', label: 'Pause', Icon: Pause, fill: true };
  if (d.status === 'error') return { id: 'retry', label: 'Retry', Icon: RotateCw };
  if (d.waitingWifi) return { id: 'data', label: 'Use mobile data', Icon: Zap };
  return { id: 'resume', label: 'Resume', Icon: Play, fill: true };
}

function saveFailure(error) {
  const reason = String(error?.message || error || '').trim();
  if (reason.includes('not implemented')) {
    return "This version of NexusHD can't save to the gallery yet. Install the newest release and try again.";
  }
  if (reason.includes('Android 10')) return 'Saving to the gallery needs Android 10 or newer.';
  return reason ? `Could not save the film. ${reason}` : 'Could not save the film. Try again.';
}

function speedLine(d) {
  if (d.status !== 'downloading') return '';
  if (!d.speed) return 'Connecting…';
  const left = d.size ? formatLeft((d.size - d.bytes) / d.speed) : '';
  return left ? `${formatSpeed(d.speed)} · ${left}` : formatSpeed(d.speed);
}

function useStorage(refreshKey) {
  const [info, setInfo] = useState(null);
  useEffect(() => {
    let off = false;
    getStorageInfo().then((result) => { if (!off) setInfo(result); });
    return () => { off = true; };
  }, [refreshKey]);
  return info;
}

const SUGGEST_KEY = 'nexushd:suggest-round';
const SUGGEST_SOURCES = [
  (page) => getTrending(page, 18),
  () => getHome(),
];

const shuffled = (list) => {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

const nextRound = () => {
  let round = 0;
  try {
    round = (parseInt(window.localStorage.getItem(SUGGEST_KEY), 10) || 0) + 1;
    window.localStorage.setItem(SUGGEST_KEY, String(round));
  } catch {
    round = Math.floor(Math.random() * 8);
  }
  return round;
};

function useSuggestions() {
  const [round, setRound] = useState(nextRound);
  const list = useMovies(async () => {
    const data = await SUGGEST_SOURCES[round % SUGGEST_SOURCES.length]((round % 2) + 1);
    return { results: shuffled((data.results || []).filter((m) => m.poster || m.poster_path)).slice(0, 16) };
  }, [round]);
  const refresh = useCallback(() => setRound(nextRound()), []);
  return { list, refresh };
}

function DownloadsSkeleton() {
  return (
    <div aria-hidden="true">
      <div className="dl-list">
        {[0, 1, 2].map((i) => (
          <div key={i} className="dl-row">
            <div className="skeleton dl-thumb" />
            <div className="dl-main">
              <div className="skeleton" style={{ height: 20, width: '60%' }} />
              <div className="skeleton" style={{ height: 14, width: '40%', marginTop: 8 }} />
              <div className="skeleton" style={{ height: 8, width: '100%', marginTop: 12, borderRadius: 99 }} />
            </div>
            <div className="skeleton" style={{ width: 54, height: 54, borderRadius: 27 }} />
          </div>
        ))}
      </div>
    </div>
  );
}

function Thumb({ item }) {
  const [loaded, setLoaded] = useState(false);
  const src = item.poster || item.poster_path || item.thumb || '';
  if (!src) return null;
  return <img src={src} alt="" loading="lazy" className={loaded ? 'loaded' : ''} onLoad={() => setLoaded(true)} />;
}

export default function Downloads() {
  const navigate = useNavigate();
  const { items, loading, supported } = useDownloads();
  const network = useNetwork();
  const [menuOpen, setMenuOpen] = useState(false);
  const [itemMenu, setItemMenu] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [player, setPlayer] = useState(null);
  const [save, setSave] = useState(null);
  const saveAbort = useRef(null);
  const [progress, setProgress] = useLocalStorage('nexushd:free-progress', {});
  const { list: suggested, refresh: refreshSuggested } = useSuggestions();
  const unfinished = useMemo(() => items.filter((d) => d.status !== 'completed'), [items]);
  const finished = useMemo(() => items.filter((d) => d.status === 'completed'), [items]);
  const totalBytes = useMemo(() => items.reduce((sum, d) => sum + (d.bytes || 0), 0), [items]);
  const running = useMemo(() => items.filter((d) => d.status === 'downloading'), [items]);
  const stopped = useMemo(() => items.filter((d) => d.status === 'paused' || d.status === 'error'), [items]);
  const storage = useStorage(Math.round(totalBytes / (16 * 1024 * 1024)));
  const free = storage ? Math.max(0, storage.quota - storage.used) : 0;
  const menuItem = itemMenu ? items.find((d) => d.id === itemMenu.id) || null : null;
  useEffect(() => { if (itemMenu && !menuItem) setItemMenu(null); }, [itemMenu, menuItem]);
  const play = async (rec) => {
    setItemMenu(null);
    if (player?.src) URL.revokeObjectURL(player.src);
    setPlayer({ rec, src: null, loading: true });
    try { const url = await getPlayableUrl(rec.id); setPlayer({ rec, src: url, loading: false }); }
    catch { setPlayer({ rec, src: null, loading: false }); }
  };
  const saveToPhone = async (rec) => {
    setItemMenu(null);
    const controller = new AbortController();
    saveAbort.current = controller;
    setSave({ rec, phase: 'saving', pct: 0, message: '' });
    let url = '';
    try {
      url = await getPlayableUrl(rec.id);
      const blob = await fetch(url).then((r) => r.blob());
      await saveToGallery(blob, galleryFileName(rec.title, rec.year), { signal: controller.signal, onProgress: (pct) => setSave((prev) => (prev && prev.phase === 'saving' ? { ...prev, pct } : prev)) });
      markSaved(rec.id);
      setSave({ rec, phase: 'done', pct: 1, message: '' });
    } catch (error) {
      if (error?.name === 'AbortError') setSave(null);
      else setSave({ rec, phase: 'error', pct: 0, message: saveFailure(error) });
    } finally { if (url) URL.revokeObjectURL(url); saveAbort.current = null; }
  };
  const at = player ? finished.findIndex((d) => d.id === player.rec.id) : -1;
  const prevRec = at > 0 ? finished[at - 1] : null;
  const nextRec = at >= 0 && at < finished.length - 1 ? finished[at + 1] : null;
  const closePlayer = () => { if (player?.src) URL.revokeObjectURL(player.src); setPlayer(null); };
  const saveProgress = useCallback((id, seconds) => setProgress((prev) => ({ ...prev, [id]: seconds })), [setProgress]);
  const runAction = (d) => { if (d.status === 'downloading') pauseDownload(d.id); else resumeDownload(d.id, true); };
  const pauseOrResumeAll = () => { if (running.length > 0) running.forEach((d) => pauseDownload(d.id)); else stopped.forEach((d) => resumeDownload(d.id, true)); };
  const topBar = (
    <header className="dl-bar">
      <div className="dl-brand"><BrandMark size={32} /><span>NEXUS<span className="accent">HD</span></span></div>
      <button className="icon-btn" onClick={() => setMenuOpen(true)} disabled={loading || items.length === 0} aria-label="Downloads options"><MoreVertical size={24} /></button>
    </header>
  );
  if (loading) return <div className="page">{topBar}<h1 className="dl-heading">Downloads</h1><DownloadsSkeleton /></div>;
  const activeRow = (d, i) => {
    const pct = percent(d); const state = stateOf(d); const action = actionOf(d); const ActionIcon = action.Icon;
    const detail = d.status === 'downloading' ? speedLine(d) : d.status === 'error' ? d.error || 'Failed' : state.label;
    return (
      <article className="dl-row" key={d.id} style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
        <button className="dl-thumb" onClick={() => setItemMenu(d)} aria-label={`Options for ${d.title}`}><Thumb item={d} /></button>
        <button className="dl-main" onClick={() => setItemMenu(d)}>
          <span className="dl-name">{d.title}</span>
          <span className="dl-sub">{d.size ? formatBytes(d.size) : 'Size unknown'}{d.seconds > 0 ? ` · ${formatDuration(d.seconds)}` : ''}</span>
          <span className={`dl-bar-track ${state.id}`} aria-hidden="true"><span style={{ width: `${Math.max(pct, d.status === 'downloading' ? 2 : 0)}%` }} /></span>
          <span className={`dl-line ${state.id}`}><b>{pct}%</b>{detail ? <span>{detail}</span> : null}</span>
        </button>
        <button className={`dl-round ${action.id}`} onClick={() => runAction(d)} aria-label={`${action.label} ${d.title}`}><ActionIcon size={24} fill={action.fill ? 'currentColor' : 'none'} /></button>
      </article>
    );
  };
  const doneRow = (d, i) => (
    <article className="dl-row done" key={d.id} style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
      <button className="dl-thumb" onClick={() => play(d)} aria-label={`Play ${d.title}`}><Thumb item={d} /></button>
      <button className="dl-main" onClick={() => play(d)}><span className="dl-name">{d.title}</span><span className="dl-sub">{formatBytes(d.size)}{d.seconds > 0 ? ` · ${formatDuration(d.seconds)}` : ''}</span></button>
      <button className="dl-round play" onClick={() => play(d)} aria-label={`Play ${d.title}`}><Play size={24} fill="currentColor" /></button>
      <button className="icon-btn dl-kebab" onClick={() => setItemMenu(d)} aria-label={`Options for ${d.title}`}><MoreVertical size={22} /></button>
    </article>
  );
  return (
    <div className="page">
      {topBar}
      <h1 className="dl-heading">Downloads</h1>
      <button className="dl-phone" onClick={() => navigate('/device')}>
        <span className="dl-phone-ic"><Smartphone size={24} /></span>
        <span className="dl-phone-text"><b>Videos on this phone</b><small>Play the videos in your gallery</small></span>
        <ChevronRight size={20} />
      </button>
      {!supported ? (
        <EmptyState icon={WifiOff} title="Downloads aren't available here" text="This browser can't save films for offline use. Try Chrome, or use the Android app." />
      ) : items.length === 0 ? (
        <EmptyState icon={Download} title="No Downloads Yet" text="Download free films and watch them offline." actionLabel="Watch Free" onAction={() => navigate('/free')} />
      ) : (<>
        <p className="dl-storage">{formatBytes(totalBytes)} on this device{storage ? ` · about ${formatBytes(free)} free` : ''}{network.wifiOnly ? ' · Wi-Fi only' : ''}</p>
        <section className="dl-section">
          <div className="dl-section-head"><span className="dl-dot" aria-hidden="true" /><h2>Downloading</h2>
            {unfinished.length > 0 && (running.length > 0 || stopped.length > 0) && <button className="dl-outline" onClick={pauseOrResumeAll}>{running.length > 0 ? <><Pause size={18} fill="currentColor" /> Pause All</> : <><Play size={18} fill="currentColor" /> Resume All</>}</button>}
          </div>
          {unfinished.length > 0 ? <div className="dl-list">{unfinished.map(activeRow)}</div> : <p className="dl-none">Nothing is downloading right now.</p>}
        </section>
        <section className="dl-section">
          <div className="dl-section-head"><span className="dl-dot done" aria-hidden="true"><Check size={17} strokeWidth={3.2} /></span><h2>Completed</h2>
            {finished.length > 0 && <button className="dl-clear" onClick={() => setConfirm({ type: 'done' })}><Trash2 size={19} /> Clear All</button>}
          </div>
          {finished.length > 0 ? <div className="dl-list">{finished.map(doneRow)}</div> : <p className="dl-none">Finished downloads show up here.</p>}
        </section>
      </>)}
      <MovieRow title="Suggested Movies" movies={suggested.data?.results} loading={suggested.loading} onOpen={(m) => navigate(`/movie/${m.id}`)} actionLabel="Refresh" onAction={refreshSuggested} />
      {menuOpen && (
        <div className="sheet-backdrop" onClick={() => setMenuOpen(false)}><div className="sheet" onClick={(e) => e.stopPropagation()}>
          <h3>Downloads</h3><div className="sheet-list">
            <button role="switch" aria-checked={network.wifiOnly} onClick={() => setWifiOnly(!network.wifiOnly)}><Wifi size={20} /> Download on Wi-Fi only<span className={`switch dl-menu-switch ${network.wifiOnly ? 'on' : ''}`} /></button>
            {running.length > 0 && <button onClick={() => { running.forEach((d) => pauseDownload(d.id)); setMenuOpen(false); }}><Pause size={20} /> Pause all</button>}
            {stopped.length > 0 && <button onClick={() => { stopped.forEach((d) => resumeDownload(d.id, true)); setMenuOpen(false); }}><Play size={20} /> Resume all</button>}
            <div className="sep" />
            {finished.length > 0 && <button className="danger-text" onClick={() => { setMenuOpen(false); setConfirm({ type: 'done' }); }}><CheckCheck size={20} /> Remove finished films</button>}
            <button className="danger-text" onClick={() => { setMenuOpen(false); setConfirm({ type: 'all' }); }}><Trash2 size={20} /> Clear all downloads</button>
          </div>
        </div></div>
      )}
      {menuItem && (
        <div className="sheet-backdrop" onClick={() => setItemMenu(null)}><div className="sheet" onClick={(e) => e.stopPropagation()}>
          <h3>{menuItem.title}</h3><div className="sheet-list">
            {menuItem.status === 'completed' && <button onClick={() => play(menuItem)}><Play size={20} /> Play</button>}
            {menuItem.status === 'completed' && <button onClick={() => saveToPhone(menuItem)}><FolderDown size={20} />{wasSaved(menuItem.id) ? 'Saved to gallery · save again' : 'Save to gallery'}</button>}
            {menuItem.status !== 'completed' && <button onClick={() => { runAction(menuItem); setItemMenu(null); }}>{(() => { const action = actionOf(menuItem); const ActionIcon = action.Icon; return <><ActionIcon size={20} /> {action.id === 'data' ? 'Download now on mobile data' : action.label}</>; })()}</button>}
            <div className="sep" />
            <button className="danger-text" onClick={() => { setConfirm({ type: 'one', item: menuItem }); setItemMenu(null); }}><Trash2 size={20} />{menuItem.status === 'completed' ? 'Remove download' : 'Cancel download'}</button>
          </div>
        </div></div>
      )}
      {confirm && (
        <div className="sheet-backdrop" onClick={() => setConfirm(null)}><div className="sheet" onClick={(e) => e.stopPropagation()}>
          <h3>{confirm.type === 'all' ? 'Clear all downloads?' : confirm.type === 'done' ? 'Remove finished films?' : `Remove "${confirm.item.title}"?`}</h3>
          <p>{confirm.type === 'all' ? 'This deletes every downloaded film from this device.' : confirm.type === 'done' ? `This deletes ${finished.length} finished ${finished.length === 1 ? 'film' : 'films'} from this device. Films still downloading are kept.` : 'This deletes the downloaded file from this device.'}</p>
          <div className="sheet-actions"><button onClick={() => setConfirm(null)}>Cancel</button>
          <button className="danger" onClick={() => { if (confirm.type === 'all') clearDownloads(); else if (confirm.type === 'done') removeCompleted(); else removeDownload(confirm.item.id); setConfirm(null); }}>{confirm.type === 'all' ? 'Clear all' : 'Remove'}</button></div>
        </div></div>
      )}
      {save && (
        <div className="sheet-backdrop" onClick={() => save.phase !== 'saving' && setSave(null)}><div className="sheet" onClick={(e) => e.stopPropagation()}>
          {save.phase === 'done' && <div className="sv-done"><CheckCircle2 size={30} /></div>}
          <h3>{save.phase === 'saving' ? 'Saving to your gallery…' : save.phase === 'done' ? 'Saved to your gallery' : 'Could not save'}</h3>
          {save.phase === 'saving' && <><p>{save.rec.title}</p><div className="sv-bar" role="progressbar" aria-valuenow={Math.round(save.pct * 100)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${Math.max(3, Math.round(save.pct * 100))}%` }} /></div><span className="sv-percent">{Math.round(save.pct * 100)}% · keep NexusHD open until it finishes</span></>}
          {save.phase === 'done' && <p>{galleryNative ? `${save.rec.title} is in Movies › NexusHD. You can find it in your Gallery.` : `${save.rec.title} was sent to your device's Downloads folder.`}</p>}
          {save.phase === 'error' && <p>{save.message}</p>}
          <div className="sheet-actions">{save.phase === 'saving' ? <button onClick={() => saveAbort.current?.abort()}>Cancel</button> : <><button onClick={() => setSave(null)}>{save.phase === 'done' ? 'Done' : 'Close'}</button>{save.phase === 'error' && <button onClick={() => saveToPhone(save.rec)}>Try again</button>}</>}</div>
        </div></div>
      )}
      {player && <VideoPlayer title={player.rec.title} src={player.src} loading={player.loading} startAt={progress[player.rec.id] || 0} onClose={closePlayer} onPrev={prevRec ? () => play(prevRec) : null} onNext={nextRec ? () => play(nextRec) : null} onProgress={(s) => saveProgress(player.rec.id, s)} />}
    </div>
  );
}
