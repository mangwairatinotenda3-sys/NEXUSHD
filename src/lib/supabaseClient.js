import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
export const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    // Google sign-in comes back with a one-time code that services/googleAuth.js
    // reads itself, so the client does not look at the address bar
    detectSessionInUrl: false,
    flowType: 'pkce',
  },
});
