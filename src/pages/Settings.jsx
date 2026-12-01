import { useEffect, useRef, useState } from 'react';
import {
  Moon,
  Bell,
  Info,
  ChevronRight,
  Search,
  Eye,
  RefreshCw,
  ShieldCheck,
  FileText,
  UserPlus,
  Sparkles,
  Compass,
  MessageSquare,
  PictureInPicture2,
  SlidersHorizontal,
  Wifi,
  Flame,
  CalendarCheck,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import Header from '../components/Header.jsx';
import BrandMark from '../components/BrandMark.jsx';
import { UpdateSheet } from '../components/UpdatePrompt.jsx';
import { PlayerSettingsSheet } from '../components/PlayerSettings.jsx';
import useLocalStorage from '../hooks/useLocalStorage.js';
import useHistory from '../hooks/useHistory.js';
import { useApp } from '../context/AppContext.jsx';
import { ensureNotificationPermission } from '../services/notify.js';
import { getPushPrefs, pushSupported, setPushPrefs, startPush, stopPush } from '../services/push.js';
import useNetwork, { setWifiOnly } from '../services/network.js';
import { autoPipEnabled, pipAvailable, setAutoPip } from '../services/pip.js';
import { openWelcome } from '../services/welcome.js';
import { APP_VERSION, BUILD, checkForUpdate, updatesSupported } from '../services/update.js';
import '../styles/update.css';

export default function Settings() {
  const navigate = useNavigate();
  const { theme, setTheme, notifications, setNotifications } = useApp();
  const [recent, setRecent] = useLocalStorage('nexushd:recent-searches', []);
  const history = useHistory();
  const [aboutOpen, setAboutOpen] = useState(false);
  const [toast, setToast] = useState('');
  const [checking, setChecking] = useState(false);
  const [update, setUpdate] = useState(null);
  const toastTimer = useRef(null);
  const network = useNetwork();
  const [pipOk, setPipOk] = useState(false);
  const [autoPip, setAutoPipState] = useState(autoPipEnabled);
  const [playerOpen, setPlayerOpen] = useState(false);
  const [pushPrefs, setPushPrefsState] = useState(getPushPrefs);

  useEffect(() => {
    let off = false;
    pipAvailable().then((ok) => {
      if (!off) setPipOk(ok);
    });
    return () => {
      off = true;
    };
  }, []);

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const showToast = (message) => {
    setToast(message);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 2400);
  };

  // Turning alerts on asks Android for permission first
  const toggleNotifications = async () => {
    if (notifications) {
      setNotifications(false);
      stopPush();
      return;
    }
    const permission = await ensureNotificationPermission();
    if (permission === 'denied') {
      showToast('Notifications are blocked. Allow them for NexusHD in Android settings.');
      return;
    }
    setNotifications(true);
    startPush({ ask: true });
  };

  const togglePref = async (key) => {
    const next = await setPushPrefs({ [key]: !pushPrefs[key] });
    setPushPrefsState(next);
  };

  const toggleAutoPip = () => {
    const next = !autoPip;
    setAutoPip(next);
    setAutoPipState(next);
    showToast(next ? 'Mini player is on' : 'Mini player is off');
  };

  const checkUpdates = async () => {
    if (checking) return;
    setChecking(true);
    try {
      const result = await checkForUpdate({ force: true });
      if (result.available) setUpdate(result);
      else showToast("You're on the latest version");
    } catch {
      showToast("Couldn't check for updates. Check your connection.");
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="page">
      <Header title="Settings" back />

      <div className="card">
        <div className="row">
          <Moon size={22} />
          <span className="row-label">App Theme</span>
          <div className="segmented" role="group" aria-label="Theme">
            <button className={theme === 'light' ? 'on' : ''} onClick={() => setTheme('light')}>
              Light
            </button>
            <button className={theme === 'dark' ? 'on' : ''} onClick={() => setTheme('dark')}>
              Dark
            </button>
          </div>
        </div>

        <button
          className="row"
          onClick={toggleNotifications}
          role="switch"
          aria-checked={notifications}
        >
          <Bell size={22} />
          <span className="row-label">Notifications</span>
          <span className={`switch ${notifications ? 'on' : ''}`} />
        </button>

        {notifications && pushSupported && (
          <>
            <button
              className="row"
              onClick={() => togglePref('trending')}
              role="switch"
              aria-checked={pushPrefs.trending}
            >
              <Flame size={22} />
              <span className="row-label">Trending picks</span>
              <span className={`switch ${pushPrefs.trending ? 'on' : ''}`} />
            </button>
            <button
              className="row"
              onClick={() => togglePref('releases')}
              role="switch"
              aria-checked={pushPrefs.releases}
            >
              <CalendarCheck size={22} />
              <span className="row-label">Release days and coming soon</span>
              <span className={`switch ${pushPrefs.releases ? 'on' : ''}`} />
            </button>
          </>
        )}

        <button className="row" onClick={() => setAboutOpen(!aboutOpen)} aria-expanded={aboutOpen}>
          <Info size={22} />
          <span className="row-label">About NexusHD</span>
          <ChevronRight
            size={20}
            className="muted"
            style={{ transform: aboutOpen ? 'rotate(90deg)' : 'none', transition: 'transform .2s' }}
          />
        </button>

        {aboutOpen && (
          <div className="about-panel">
            NexusHD helps you discover movies and series, watch trailers, and keep your library in one
            place. Movie data is provided by TMDB. This product uses the TMDB API but is not endorsed or
            certified by TMDB.
          </div>
        )}

        <button className="row" onClick={() => navigate('/legal/privacy')}>
          <ShieldCheck size={22} />
          <span className="row-label">Privacy Policy</span>
          <ChevronRight size={20} className="muted" />
        </button>

        <button className="row" onClick={() => navigate('/legal/terms')}>
          <FileText size={22} />
          <span className="row-label">Terms of Use</span>
          <ChevronRight size={20} className="muted" />
        </button>

        <div className="row">
          <span style={{ width: 22 }} />
          <span className="row-label">Version</span>
          <span className="muted">
            v{APP_VERSION}
            {BUILD ? ` · build ${BUILD}` : ''}
          </span>
        </div>

        {updatesSupported() && (
          <button className="row" onClick={checkUpdates} disabled={checking}>
            <RefreshCw size={22} />
            <span className="row-label">Check for updates</span>
            <span className="row-status">{checking ? 'Checking…' : ''}</span>
            <ChevronRight size={20} className="muted" />
          </button>
        )}
      </div>

      <div className="card">
        <button className="row" onClick={() => setPlayerOpen(true)}>
          <SlidersHorizontal size={22} />
          <span className="row-label">Player settings</span>
          <ChevronRight size={20} className="muted" />
        </button>

        <button
          className="row"
          onClick={() => setWifiOnly(!network.wifiOnly)}
          role="switch"
          aria-checked={network.wifiOnly}
        >
          <Wifi size={22} />
          <span className="row-label">Download on Wi-Fi only</span>
          <span className={`switch ${network.wifiOnly ? 'on' : ''}`} />
        </button>

        {pipOk && (
          <button className="row" onClick={toggleAutoPip} role="switch" aria-checked={autoPip}>
            <PictureInPicture2 size={22} />
            <span className="row-label">Mini player when I leave the app</span>
            <span className={`switch ${autoPip ? 'on' : ''}`} />
          </button>
        )}
      </div>

      <div className="card">
        <button className="row" onClick={() => openWelcome('invite')}>
          <UserPlus size={22} />
          <span className="row-label">Invite friends</span>
          <ChevronRight size={20} className="muted" />
        </button>

        <button className="row" onClick={() => openWelcome('feedback')}>
          <MessageSquare size={22} />
          <span className="row-label">Send feedback</span>
          <ChevronRight size={20} className="muted" />
        </button>

        <button className="row" onClick={() => openWelcome('news')}>
          <Sparkles size={22} />
          <span className="row-label">What's new</span>
          <ChevronRight size={20} className="muted" />
        </button>

        <button className="row" onClick={() => openWelcome('welcome')}>
          <Compass size={22} />
          <span className="row-label">Welcome tour</span>
          <ChevronRight size={20} className="muted" />
        </button>
      </div>

      <div className="card">
        <button
          className="row"
          disabled={recent.length === 0}
          style={recent.length === 0 ? { opacity: 0.45 } : undefined}
          onClick={() => {
            setRecent([]);
            showToast('Search history cleared');
          }}
        >
          <Search size={22} />
          <span className="row-label">Clear search history</span>
          <span className="muted">{recent.length}</span>
        </button>
        <button
          className="row"
          disabled={history.items.length === 0}
          style={history.items.length === 0 ? { opacity: 0.45 } : undefined}
          onClick={() => {
            history.clear();
            showToast('Recently viewed cleared');
          }}
        >
          <Eye size={22} />
          <span className="row-label">Clear recently viewed</span>
          <span className="muted">{history.items.length}</span>
        </button>
      </div>

      <div className="brand-card">
        <BrandMark size={52} />
        <div className="brand-name">
          NEXUS<span>HD</span>
        </div>
        <div className="brand-tag">Stream · Download · Enjoy</div>
        <div className="brand-tag" style={{ marginTop: 6 }}>
          Made for movie lovers ❤️
        </div>
      </div>

      {playerOpen && <PlayerSettingsSheet onClose={() => setPlayerOpen(false)} />}

      {update && <UpdateSheet info={update} onLater={() => setUpdate(null)} />}

      {toast && <div className="toast" style={{ bottom: 'calc(var(--safe-bottom) + 24px)' }}>{toast}</div>}
    </div>
  );
}
