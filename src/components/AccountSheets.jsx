import { useEffect, useRef, useState } from 'react';
import { AlertCircle, AtSign, Check, Trash2, User, X } from 'lucide-react';
import {
  Field,
  NAME_HINT,
  cleanUsername,
  usernameProblem,
} from './AuthForms.jsx';
import { cooldownLeft } from '../context/AuthContext.jsx';
import '../styles/profile.css';
import '../styles/google-auth.css';

const offline = () => typeof navigator !== 'undefined' && navigator.onLine === false;
const NO_CONNECTION = 'No connection. Check your internet and try again.';
const BIO_MAX = 80;
const NAME_LEN = 30;

function ErrorBox({ text }) {
  if (!text) return null;
  return (
    <div className="form-error" role="alert">
      <AlertCircle size={18} />
      <span>{text}</span>
    </div>
  );
}

/* ---------- Edit profile (name, @username, bio) ---------- */

const SAVE_ERRORS = {
  taken: 'That username is taken. Try another one.',
  invalid: NAME_HINT,
  name_invalid: 'Enter a name between 1 and 30 characters.',
  bio_long: `Your bio can have up to ${BIO_MAX} characters.`,
  network: 'Could not save. Check your connection and try again.',
};

export function EditProfileSheet({ profile, fallbackName, onCheck, onSave, onClose }) {
  const currentUser = profile?.username || '';
  const [name, setName] = useState(profile?.display_name || fallbackName || '');
  const [username, setUsername] = useState(currentUser);
  const [bio, setBio] = useState(profile?.bio || '');
  const [status, setStatus] = useState('same'); // same | checking | ok | taken | invalid | error
  const [problem, setProblem] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const days = cooldownLeft(profile);
  const locked = days > 0 && Boolean(currentUser);
  const seq = useRef(0);

  // checks the username a moment after typing stops
  useEffect(() => {
    const value = cleanUsername(username);
    if (locked || value === currentUser) {
      setStatus('same');
      setProblem('');
      return undefined;
    }
    const bad = usernameProblem(value);
    if (bad) {
      setStatus('invalid');
      setProblem(bad);
      return undefined;
    }
    setProblem('');
    setStatus('checking');
    const mine = ++seq.current;
    const timer = setTimeout(async () => {
      const result = await onCheck(value);
      if (mine !== seq.current) return;
      setStatus(result === 'ok' || result === 'mine' ? (result === 'mine' ? 'same' : 'ok') : result);
    }, 450);
    return () => clearTimeout(timer);
  }, [username, currentUser, locked, onCheck]);

  const value = cleanUsername(username);
  const canSave =
    !busy &&
    name.trim().length > 0 &&
    (status === 'ok' || status === 'same' || status === 'error');

  const save = async (e) => {
    e.preventDefault();
    if (!canSave) return;
    if (offline()) {
      setError(NO_CONNECTION);
      return;
    }
    setBusy(true);
    setError('');
    const res = await onSave({
      displayName: name.trim(),
      username: locked ? currentUser : value,
      bio: bio.trim(),
    });
    setBusy(false);
    if (res.error === 'cooldown') {
      setError(`You can change your username again in ${res.days || days} days.`);
    } else if (res.error) {
      setError(SAVE_ERRORS[res.error] || SAVE_ERRORS.network);
      if (res.error === 'taken') setStatus('taken');
    } else {
      onClose(true);
    }
  };

  let hint = null;
  if (locked) {
    hint = <div className="un-status">You can change your username again in {days} {days === 1 ? 'day' : 'days'}.</div>;
  } else if (status === 'checking') {
    hint = <div className="un-status">Checking…</div>;
  } else if (status === 'ok') {
    hint = (
      <div className="un-status ok">
        <Check size={14} /> @{value} is available
      </div>
    );
  } else if (status === 'taken') {
    hint = (
      <div className="un-status bad">
        <X size={14} /> @{value} is taken
      </div>
    );
  } else if (status === 'error') {
    hint = <div className="un-status">Could not check right now. You can still save.</div>;
  } else {
    hint = <div className="un-status">You can change it once every 30 days.</div>;
  }

  return (
    <div className="sheet-backdrop" onClick={() => !busy && onClose()}>
      <form className="sheet tall" onClick={(e) => e.stopPropagation()} onSubmit={save} noValidate>
        <h3>Edit profile</h3>
        <p>This is how you show up in NexusHD.</p>
        <ErrorBox text={error} />

        <Field
          label="Name"
          icon={User}
          value={name}
          maxLength={NAME_LEN}
          onChange={(e) => {
            setName(e.target.value);
            setError('');
          }}
          placeholder="Your name"
          autoComplete="name"
        />

        <Field
          label="Username"
          icon={AtSign}
          error={status === 'invalid' ? problem : ''}
          hint={hint}
          value={username}
          maxLength={30}
          disabled={locked}
          onChange={(e) => {
            setUsername(e.target.value.replace(/\s/g, ''));
            setError('');
          }}
          placeholder="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
        />

        <div className="field">
          <div className="field-label">Bio</div>
          <div className="field-box bio-box">
            <textarea
              aria-label="Bio"
              value={bio}
              maxLength={BIO_MAX}
              rows={2}
              placeholder="Tell people what you like to watch"
              onChange={(e) => {
                setBio(e.target.value.replace(/\n/g, ' '));
                setError('');
              }}
            />
          </div>
          <div className="bio-count">
            {bio.length}/{BIO_MAX}
          </div>
        </div>

        <div className="sheet-actions">
          <button type="button" onClick={() => onClose()} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={!canSave}>
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </div>
  );
}

/* ---------- Photo ---------- */

/* Crops the picked photo to a square and shrinks it, so uploads are small */
async function toSquareJpeg(file, size = 320) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read this image'));
      el.src = url;
    });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const sx = (img.naturalWidth - side) / 2;
    const sy = (img.naturalHeight - side) / 2;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    canvas.getContext('2d').drawImage(img, sx, sy, side, side, 0, 0, size, size);
    return await new Promise((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Could not process this image'))),
        'image/jpeg',
        0.86
      )
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function PhotoSheet({ hasPhoto, initial, onSave, onRemove, onClose }) {
  const fileRef = useRef(null);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => () => preview && URL.revokeObjectURL(preview.url), [preview]);

  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    if (!file.type.startsWith('image/')) {
      setError('Please choose a photo.');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setError('That photo is too large. Choose one under 20 MB.');
      return;
    }
    try {
      const blob = await toSquareJpeg(file);
      setPreview({ blob, url: URL.createObjectURL(blob) });
    } catch (err) {
      setError(err.message);
    }
  };

  const save = async () => {
    if (!preview || busy) return;
    if (offline()) {
      setError(NO_CONNECTION);
      return;
    }
    setBusy(true);
    setError('');
    const err = await onSave(preview.blob);
    setBusy(false);
    if (err) setError('Could not upload the photo. Please try again.');
    else onClose(true);
  };

  const remove = async () => {
    if (busy) return;
    if (offline()) {
      setError(NO_CONNECTION);
      return;
    }
    setBusy(true);
    setError('');
    const err = await onRemove();
    setBusy(false);
    if (err) setError('Could not remove the photo. Please try again.');
    else onClose(true);
  };

  return (
    <div className="sheet-backdrop" onClick={() => !busy && onClose()}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <h3>Profile photo</h3>
        <p>{preview ? 'Looks good? It will be shown as a circle.' : 'Pick a photo from your gallery.'}</p>

        <div className="photo-preview">
          {preview ? <img src={preview.url} alt="New profile" /> : <span>{initial}</span>}
        </div>

        <ErrorBox text={error} />

        <input ref={fileRef} type="file" accept="image/*" hidden onChange={pick} />

        {preview ? (
          <div className="sheet-actions">
            <button type="button" onClick={() => fileRef.current?.click()} disabled={busy}>
              Choose another
            </button>
            <button type="button" className="primary" onClick={save} disabled={busy}>
              {busy ? 'Uploading…' : 'Save photo'}
            </button>
          </div>
        ) : (
          <div className="sheet-actions">
            {hasPhoto && (
              <button type="button" className="danger" onClick={remove} disabled={busy}>
                {busy ? 'Removing…' : 'Remove'}
              </button>
            )}
            <button type="button" className="primary" onClick={() => fileRef.current?.click()}>
              Choose photo
            </button>
          </div>
        )}
        <button type="button" className="sheet-cancel" onClick={() => onClose()} disabled={busy}>
          Cancel
        </button>
      </div>
    </div>
  );
}

/* ---------- Sign out ---------- */

export function SignOutSheet({ onConfirm, onClose }) {
  const [busy, setBusy] = useState(false);

  const go = async () => {
    setBusy(true);
    await onConfirm();
    setBusy(false);
  };

  return (
    <div className="sheet-backdrop" onClick={() => !busy && onClose()}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <h3>Sign out?</h3>
        <p>
          Your lists and ratings stay safe in your account. You can sign back in any time with Google.
        </p>
        <div className="sheet-actions">
          <button type="button" onClick={() => onClose()} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="danger" onClick={go} disabled={busy}>
            {busy ? 'Signing out…' : 'Sign out'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------- Delete account ---------- */

export function DeleteAccountSheet({ onDelete, onClose }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const ready = text.trim().toUpperCase() === 'DELETE';

  const go = async (e) => {
    e.preventDefault();
    if (!ready || busy) return;
    if (offline()) {
      setError(NO_CONNECTION);
      return;
    }
    setBusy(true);
    setError('');
    const err = await onDelete();
    if (err) {
      setBusy(false);
      setError('Could not delete the account. Check your connection and try again.');
    }
  };

  return (
    <div className="sheet-backdrop" onClick={() => !busy && onClose()}>
      <form className="sheet" onClick={(e) => e.stopPropagation()} onSubmit={go} noValidate>
        <h3>Delete your account?</h3>
        <p>
          This permanently deletes your profile, your photo, your lists, ratings and saved titles, on
          every device. Downloads stored on this phone are not affected. This cannot be undone.
        </p>
        <ErrorBox text={error} />
        <Field
          label="Type DELETE to confirm"
          icon={Trash2}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="DELETE"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
        />
        <div className="sheet-actions">
          <button type="button" onClick={() => onClose()} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="danger" disabled={!ready || busy}>
            {busy ? 'Deleting…' : 'Delete account'}
          </button>
        </div>
      </form>
    </div>
  );
  }
