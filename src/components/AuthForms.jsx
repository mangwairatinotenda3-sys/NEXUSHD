import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, Bookmark, CheckCircle2, Star, Trophy } from 'lucide-react';
import BrandMark from './BrandMark.jsx';
import { onGoogleStatus } from '../services/googleAuth.js';
import '../styles/profile.css';
import '../styles/google-auth.css';

/* Usernames work like on TikTok: lowercase letters, numbers, underscores and
   periods, 3 to 24 characters. The server checks the same rules. */
export const NAME_MAX = 24;
export const NAME_HINT = '3–24 letters, numbers, underscores or periods';

const NO_CONNECTION = 'No connection. Check your internet and try again.';
const offline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

/* What the person typed, made into a username (no @, no capitals, no spaces) */
export const cleanUsername = (value) =>
  String(value || '')
    .trim()
    .replace(/^@+/, '')
    .toLowerCase();

/* '' when the username follows the rules, otherwise what is wrong with it */
export function usernameProblem(name) {
  if (name.length < 3) return 'Use at least 3 characters';
  if (name.length > NAME_MAX) return `Use at most ${NAME_MAX} characters`;
  if (!/^[a-z0-9_.]+$/.test(name)) return 'Only letters, numbers, underscores and periods';
  if (name.startsWith('.') || name.endsWith('.')) return 'A username cannot start or end with a period';
  if (name.includes('..')) return 'No two periods in a row';
  return '';
}

/* Turns an error into a sentence a person can act on */
export function friendlyError(error) {
  const text = typeof error === 'string' ? error : error?.message || '';
  const msg = text.toLowerCase();
  if (error?.code === '23505' || msg.includes('duplicate key') || msg.includes('already taken'))
    return 'That username is taken. Try another one.';
  if (msg.includes('database error'))
    return 'We could not create your account. Please try again in a moment.';
  if (msg.includes('provider is not enabled') || msg.includes('unsupported provider'))
    return 'Google sign-in is not switched on yet.';
  if (msg.includes('rate limit') || msg.includes('too many'))
    return 'Too many attempts. Please wait a moment and try again.';
  if (msg.includes('network') || msg.includes('fetch') || msg.includes('failed to load'))
    return NO_CONNECTION;
  return 'Something went wrong. Please try again.';
}

export function Field({ label, icon: Icon, error, right, hint, ...inputProps }) {
  return (
    <div className="field">
      <div className="field-label">{label}</div>
      <div className={`field-box ${error ? 'bad' : ''}`}>
        <Icon size={19} />
        <input aria-label={label} {...inputProps} />
        {right}
      </div>
      {error ? <div className="field-hint">{error}</div> : hint || null}
    </div>
  );
}

/* The four-colour Google "G" */
export function GoogleLogo({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

/* ---------- Sign in ---------- */

export function SignInScreen({ onGoogle, initialInfo, initialError }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError || '');
  const [info, setInfo] = useState(initialInfo || '');

  // the message after deleting an account, or a sign-in that failed while the app was opening
  useEffect(() => {
    if (initialInfo) setInfo(initialInfo);
  }, [initialInfo]);
  useEffect(() => {
    if (initialError) setError(initialError);
  }, [initialError]);

  // the sign-in happens in the browser: follow what it reports
  useEffect(
    () =>
      onGoogleStatus(({ status, message }) => {
        if (status === 'working') {
          setBusy(true);
          setError('');
        } else if (status === 'error') {
          setBusy(false);
          setError(message || 'Google sign-in did not finish. Please try again.');
        } else {
          setBusy(false);
        }
      }),
    []
  );

  // coming back with the Back button after Google: the button works again
  useEffect(() => {
    const show = (e) => e.persisted && setBusy(false);
    window.addEventListener('pageshow', show);
    return () => window.removeEventListener('pageshow', show);
  }, []);

  const go = async () => {
    if (busy) return;
    setError('');
    setInfo('');
    if (offline()) {
      setError(NO_CONNECTION);
      return;
    }
    setBusy(true);
    const err = await onGoogle();
    if (err) {
      setBusy(false);
      setError(friendlyError(err));
    }
  };

  return (
    <div className="gs-wrap">
      <div className="gs-brand">
        <BrandMark size={64} />
        <h2>Welcome to NexusHD</h2>
        <p>Sign in with Google to keep your lists, ratings and progress on every phone.</p>
      </div>

      {info && (
        <div className="form-info" role="status">
          <CheckCircle2 size={18} />
          <span>{info}</span>
        </div>
      )}
      {error && (
        <div className="form-error" role="alert">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      <button type="button" className="gs-btn" onClick={go} disabled={busy}>
        {busy ? <span className="gs-spin" aria-hidden="true" /> : <GoogleLogo />}
        <span>{busy ? 'Waiting for Google…' : 'Continue with Google'}</span>
      </button>

      <ul className="gs-perks">
        <li>
          <Bookmark size={18} />
          <span>Your list follows you to every device</span>
        </li>
        <li>
          <Star size={18} />
          <span>Ratings, notes and your own lists</span>
        </li>
        <li>
          <Trophy size={18} />
          <span>Levels and achievements as you watch</span>
        </li>
      </ul>

      <p className="auth-legal">
        By continuing you agree to the{' '}
        <button type="button" onClick={() => navigate('/legal/terms')}>
          Terms of Use
        </button>{' '}
        and{' '}
        <button type="button" onClick={() => navigate('/legal/privacy')}>
          Privacy Policy
        </button>
        .
      </p>
      <p className="gs-note">
        NexusHD only receives your name, email address and photo from Google, never your Google
        password. You can also use NexusHD without an account.
      </p>
    </div>
  );
  }
