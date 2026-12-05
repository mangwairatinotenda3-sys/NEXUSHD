import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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
  LogIn,
  LogOut,
  Camera,
  Pencil,
  Trash2,
  BellRing,
  ExternalLink,
  Video,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import Header from '../components/Header.jsx';
import BrandMark from '../components/BrandMark.jsx';
import { UpdateSheet } from '../components/UpdatePrompt.jsx';
import {
  DeleteAccountSheet,
  EditProfileSheet,
  PhotoSheet,
  SignOutSheet,
} from '../components/AccountSheets.jsx';
import { PlayerSettingsSheet } from '../components/PlayerSettings.jsx';
import useLocalStorage from '../hooks/useLocalStorage.js';
import useHistory from '../hooks/useHistory.js';
import { useApp } from '../context/AppContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { ensureNotificationPermission } from '../services/notify.js';
import { getPushPrefs, pushSupported, setPushPrefs, startPush, stopPush } from '../services/push.js';
import useNetwork, { setWifiOnly } from '../services/network.js';
import { autoPipEnabled, pipAvailable, setAutoPip } from '../services/pip.js';
import {
  notificationStatus,
  onReturn,
  openAppSettings,
  openNotificationSettings,
  permissionsSupported,
  requestNotifications,
} from '../services/permissions.js';
import { galleryAccess, galleryNative, requestGalleryAccess } from '../services/gallery.js';
import { openWelcome } from '../services/welcome.js';
import { APP_VERSION, BUILD, checkForUpdate, updatesSupported } from '../services/update.js';
import '../styles/account.css';
import '../styles/update.css';

/* Sheets are drawn on the app shell, so the bottom menu can never cover them */
const layer = (node) => {
  const shell = typeof document !== 'undefined' ? document.querySelector('.app-shell') : null;
  return shell ? createPortal(node, shell) : node;
};

export default function Settings() {
  const navigate = useNavigate();
  const { theme, setTheme, notifications, setNotifications } = useApp();
  const {
    user,
    profile,
    loading: authLoading,
    signOut,
    deleteAccount,
    checkUsername,
    updateProfile,
    uploadAvatar,
    removeAvatar,
  } = useAuth();
  const [sheet, setSheet] = useState(null); // 'name' | 'photo' | 'signout' | 'delete'
  const switching = useRef(false);
  const [permission, setPermission] = useState(null); // granted | denied | prompt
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

  // what the phone allows right now; checked again when you come back from the phone's settings
  useEffect(() => {
    if (!permissionsSupported) return undefined;
    let off = false;
    const check = () =>
      notificationStatus().then((status) => {
        if (!off) setPermission(status);
      });
    check();
    const stop = onReturn(check);
    return () => {
      off = true;
      stop();
    };
  }, []);

  // the Videos permission is only asked for when you open Videos on this phone
  const [videoAccess, setVideoAccess] = useState(galleryNative ? null : 'unsupported');
  useEffect(() => {
    if (!galleryNative) return undefined;
    let off = false;
    const check = () =>
      galleryAccess().then((state) => {
        if (!off) setVideoAccess(state);
      });
    check();
    const stop = onReturn(check);
    return () => {
      off = true;
      stop();
    };
  }, []);

  const videoPermission = async () => {
    if (videoAccess === 'prompt') {
      const ok = await requestGalleryAccess();
      setVideoAccess(ok ? 'granted' : 'prompt');
      showToast(ok ? 'Videos are allowed' : 'Videos are off. You can allow them in your phone settings.');
      return;
    }
    if (!(await openAppSettings())) showToast("Couldn't open the phone settings");
  };

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const showToast = (message) => {
    setToast(message);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 2400);
  };

  // Turning alerts on asks Android for permission first
  const toggleNotifications = async () => {
    if (switching.current) return; // ignore fast double taps while Android is being asked
    switching.current = true;
    try {
      if (notifications) {
        setNotifications(false);
        await stopPush();
        return;
      }
      const permission = await ensureNotificationPermission();
      if (permission === 'denied') {
        showToast('Notifications are blocked. Allow them for NexusHD in Android settings.');
        return;
      }
      setNotifications(true);
      await startPush({ ask: true });
    } finally {
      switching.current = false;
    }
  };

  // Permissions > Notifications: asks the first time, otherwise opens the phone's settings
  const notificationPermission = async () => {
    if (permission === 'prompt') {
      const result = await requestNotifications();
      setPermission(result);
      if (result === 'granted') {
        setNotifications(true);
        startPush({ ask: true });
        showToast('Notifications are allowed');
      } else {
        showToast('Notifications are off. You can allow them in your phone settings.');
      }
      return;
    }
    if (!(await openNotificationSettings())) showToast("Couldn't open the phone settings");
  };

  const togglePref = async (key) => {
    const wanted = { ...pushPrefs, [key]: !pushPrefs[key] };
    setPushPrefsState(wanted); // the switch moves at once
    const saved = await setPushPrefs({ [key]: wanted[key] });
    setPushPrefsState(saved);
  };

  const doSignOut = async () => {
    await signOut();
    setSheet(null);
    showToast('Signed out');
  };

  const doDelete = async () => {
    const err = await deleteAccount();
    if (!err) navigate('/profile', { replace: true, state: { farewell: true } });
    return err;
  };

  const accountName = profile?.display_name || user?.user_metadata?.full_name || profile?.username || user?.email || '';
  const handle = profile?.username || '';
  const avatarUrl = profile?.avatar_url || '';
  const initial = (accountName || '?').charAt(0).toUpperCase();

  const closeSheet = (message) => (done) => {
    setSheet(null);
    if (done === true && message) showToast(message);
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

      {authLoading ? (
        <div className="card" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="row">
              <div className="skeleton" style={{ width: 22, height: 22 }} />
              <div className="skeleton" style={{ flex: 1, height: 16 }} />
            </div>
          ))}
        </div>
      ) : user ? (
        <>
          <div className="section-label">Account</div>
          <div className="card">
            <button className="row" onClick={() => setSheet('name')}>
              <Pencil size={22} />
              <span className="row-label">Edit profile</span>
              <span className="muted" style={{ maxWidth: '45%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {handle ? `@${handle}` : accountName}
              </span>
              <ChevronRight size={20} className="muted" />
            </button>
            <button className="row" onClick={() => setSheet('photo')}>
              <Camera size={22} />
              <span className="row-label">Profile photo</span>
              <ChevronRight size={20} className="muted" />
            </button>
            <button className="row" onClick={() => setSheet('signout')}>
              <LogOut size={22} />
              <span className="row-label">Sign out</span>
              <ChevronRight size={20} className="muted" />
            </button>
          </div>
          <div className="section-label">App</div>
        </>
      ) : (
        <div className="card">
          <button className="row" onClick={() => navigate('/profile')}>
            <LogIn size={22} />
            <span className="row-label">Sign in with Google</span>
            <ChevronRight size={20} className="muted" />
          </button>
        </div>
      )}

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

      {permissionsSupported && (
        <>
          <div className="section-label">Permissions</div>
          <div className="card">
            {permission === null ? (
              <div className="row" aria-busy="true">
                <div className="skeleton" style={{ width: 22, height: 22 }} />
                <div className="skeleton" style={{ flex: 1, height: 16 }} />
              </div>
            ) : (
              <button className="row" onClick={notificationPermission}>
                <BellRing size={22} />
                <span className="row-label">Notifications</span>
                <span
                  className="muted"
                  style={permission === 'granted' ? { color: '#34c759' } : permission === 'denied' ? { color: '#ff5a5f' } : undefined}
                >
                  {permission === 'granted' ? 'Allowed' : permission === 'denied' ? 'Not allowed' : 'Not asked yet'}
                </span>
                <ChevronRight size={20} className="muted" />
              </button>
            )}
            {videoAccess && videoAccess !== 'unsupported' && (
              <button className="row" onClick={videoPermission}>
                <Video size={22} />
                <span className="row-label">Videos</span>
                <span className="muted" style={videoAccess === 'granted' ? { color: '#34c759' } : undefined}>
                  {videoAccess === 'granted' ? 'Allowed' : 'Not allowed'}
                </span>
                <ChevronRight size={20} className="muted" />
              </button>
            )}
            <button
              className="row"
              onClick={async () => {
                if (!(await openAppSettings())) showToast("Couldn't open the phone settings");
              }}
            >
              <ExternalLink size={22} />
              <span className="row-label">Phone settings for NexusHD</span>
              <ChevronRight size={20} className="muted" />
            </button>
            <div className="about-panel">
              NexusHD uses Notifications for movie alerts and download progress, and Videos only when you open
              Videos on this phone. It never asks for your camera, location, contacts or microphone.
            </div>
          </div>
        </>
      )}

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

      {user && !authLoading && (
        <div className="card">
          <button className="row" onClick={() => setSheet('delete')} style={{ color: '#ff5a5f' }}>
            <Trash2 size={22} />
            <span className="row-label">Delete account</span>
            <ChevronRight size={20} className="muted" />
          </button>
        </div>
      )}

      <div className="brand-card">
        <BrandMark size={52} />
        <div className="brand-name">
          NEXUS<span>HD</span>
        </div>
        <div className="brand-tag">Stream · Download · Enjoy</div>
      </div>

      {sheet === 'name' &&
        layer(
          <EditProfileSheet
            profile={profile}
            fallbackName={accountName}
            onCheck={checkUsername}
            onSave={updateProfile}
            onClose={closeSheet('Profile updated')}
          />
        )}

       {sheet === 'photo' &&
        layer(
          <PhotoSheet
            hasPhoto={Boolean(avatarUrl)}
            initial={initial}
            onSave={uploadAvatar}
            onRemove={removeAvatar}
            onClose={closeSheet('Profile photo updated')}
          />
        )}

      {sheet === 'signout' && layer(<SignOutSheet onConfirm={doSignOut} onClose={() => setSheet(null)} />)}

      {sheet === 'delete' && layer(<DeleteAccountSheet onDelete={doDelete} onClose={() => setSheet(null)} />)}

      {playerOpen && <PlayerSettingsSheet onClose={() => setPlayerOpen(false)} />}

      {update && <UpdateSheet info={update} onLater={() => setUpdate(null)} />}

      {toast && <div className="toast" style={{ bottom: 'calc(var(--safe-bottom) + 24px)' }}>{toast}</div>}
    </div>
  );
}
