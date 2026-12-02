import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { googleReady, signInWithGoogle, takeGoogleError } from '../services/googleAuth.js';

const AuthContext = createContext(null);

const AVATAR_BUCKET = 'avatars';
const PROFILE_FIELDS = 'username, display_name, bio, avatar_url, username_changed_at';
const BASIC_FIELDS = 'username, avatar_url';

/* How long a username stays before it can be changed again (the server checks it too) */
export const USERNAME_COOLDOWN_DAYS = 30;

/* Days left before the username can change again (0 = it can be changed now) */
export function cooldownLeft(profile) {
  const at = profile?.username_changed_at ? new Date(profile.username_changed_at).getTime() : 0;
  if (!at) return 0;
  const left = at + USERNAME_COOLDOWN_DAYS * 86400000 - Date.now();
  return left > 0 ? Math.ceil(left / 86400000) : 0;
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [linkError, setLinkError] = useState('');

  useEffect(() => {
    let active = true;

    const start = async () => {
      // coming back from Google on the web: finish the sign-in first
      await googleReady;
      const { data } = await supabase.auth.getSession();
      if (!active) return;
      setLinkError(takeGoogleError());
      setSession(data.session);
      setLoading(false);
    };
    start().catch(() => active && setLoading(false));

    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const userId = session?.user?.id;

  useEffect(() => {
    if (!userId) {
      setProfile(null);
      return undefined;
    }
    let active = true;
    (async () => {
      let { data, error } = await supabase
        .from('profiles')
        .select(PROFILE_FIELDS)
        .eq('id', userId)
        .maybeSingle();
      // the new profile columns are not there yet: fall back to the basic ones
      if (error) {
        ({ data } = await supabase.from('profiles').select(BASIC_FIELDS).eq('id', userId).maybeSingle());
      }
      if (active) setProfile(data);
    })();
    return () => {
      active = false;
    };
  }, [userId]);

  const signOut = useCallback(() => supabase.auth.signOut(), []);

  /* ---------- Profile ---------- */

  // 'ok' | 'taken' | 'invalid' | 'mine'
  const checkUsername = useCallback(async (username) => {
    const { data, error } = await supabase.rpc('check_username', { p_username: username });
    if (error) return 'error';
    return data || 'error';
  }, []);

  /* Saves the name, username and bio together. Returns { error, days }:
     error is null, or 'taken' | 'invalid' | 'cooldown' | 'name_invalid' | 'bio_long' | 'network' */
  const updateProfile = useCallback(
    async ({ displayName, username, bio }) => {
      if (!userId) return { error: 'signin' };
      const { data, error } = await supabase.rpc('update_profile', {
        p_display_name: displayName,
        p_username: username,
        p_bio: bio,
      });
      if (error || !data) return { error: 'network' };
      if (!data.ok) return { error: data.error || 'network', days: data.days || 0 };
      setProfile((p) => ({ ...(p || {}), ...data.profile }));
      return { error: null };
    },
    [userId]
  );

  const saveAvatarUrl = useCallback(
    async (avatar_url) => {
      const { error } = await supabase.from('profiles').update({ avatar_url }).eq('id', userId);
      if (error) return error;
      setProfile((p) => ({ ...(p || {}), avatar_url }));
      return null;
    },
    [userId]
  );

  const uploadAvatar = useCallback(
    async (blob) => {
      if (!userId) return new Error('Not signed in');
      const path = `${userId}/avatar.jpg`;
      const { error } = await supabase.storage
        .from(AVATAR_BUCKET)
        .upload(path, blob, { upsert: true, contentType: 'image/jpeg', cacheControl: '3600' });
      if (error) return error;
      const { data } = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path);
      // the number on the end makes phones load the new picture instead of the old one
      return saveAvatarUrl(`${data.publicUrl}?v=${Date.now()}`);
    },
    [userId, saveAvatarUrl]
  );

  const removeAvatar = useCallback(async () => {
    if (!userId) return new Error('Not signed in');
    await supabase.storage.from(AVATAR_BUCKET).remove([`${userId}/avatar.jpg`]);
    return saveAvatarUrl(null);
  }, [userId, saveAvatarUrl]);

  /* ---------- Delete account ---------- */

  const deleteAccount = useCallback(async () => {
    if (!userId) return new Error('Not signed in');
    await supabase.storage.from(AVATAR_BUCKET).remove([`${userId}/avatar.jpg`]);
    const { error } = await supabase.rpc('delete_my_account');
    if (error) return error;
    try {
      window.localStorage.removeItem('nexushd:watchlist');
      window.localStorage.removeItem('nexushd:watchlist-owner');
    } catch {
      /* storage unavailable */
    }
    await supabase.auth.signOut({ scope: 'local' });
    return null;
  }, [userId]);

  const value = useMemo(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      loading,
      linkError,
      signInWithGoogle,
      signOut,
      checkUsername,
      updateProfile,
      uploadAvatar,
      removeAvatar,
      deleteAccount,
    }),
    [
      session,
      profile,
      loading,
      linkError,
      signOut,
      checkUsername,
      updateProfile,
      uploadAvatar,
      removeAvatar,
      deleteAccount,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
