import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const preferenceKey = "automind-remember-me";

export function setRememberMe(value) {
  sessionStorage.setItem(preferenceKey, value ? "yes" : "no");
}

export const authStorage = {
  getItem(key) {
    return sessionStorage.getItem(key) ?? localStorage.getItem(key);
  },
  setItem(key, value) {
    const remember = sessionStorage.getItem(preferenceKey) === "yes" ||
      (sessionStorage.getItem(preferenceKey) === null && localStorage.getItem(key) !== null);
    const target = remember ? localStorage : sessionStorage;
    const other = remember ? sessionStorage : localStorage;
    target.setItem(key, value);
    other.removeItem(key);
  },
  removeItem(key) {
    sessionStorage.removeItem(key);
    localStorage.removeItem(key);
  },
};

export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: { storage: authStorage, persistSession: true, autoRefreshToken: true },
});
