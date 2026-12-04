import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const configured = Boolean(url && key && url.startsWith("https://") && !url.includes("SEU-PROJETO"));
let instance: SupabaseClient | null = null;

// A checked login survives browser restarts. An unchecked login stays in the current tab.
const sessionStorageChoice = {
  getItem(k: string) {
    if (typeof window === "undefined") return null;
    return (localStorage.getItem("centroar-remember") === "yes" ? localStorage : sessionStorage).getItem(k);
  },
  setItem(k: string, v: string) {
    if (typeof window === "undefined") return;
    (localStorage.getItem("centroar-remember") === "yes" ? localStorage : sessionStorage).setItem(k, v);
  },
  removeItem(k: string) {
    if (typeof window === "undefined") return;
    localStorage.removeItem(k); sessionStorage.removeItem(k);
  }
};

export function setRemember(remember: boolean) {
  const keys = Object.keys(localStorage).filter(k => k.startsWith("sb-") && k.endsWith("-auth-token"));
  for (const k of keys) localStorage.removeItem(k);
  const sessionKeys = Object.keys(sessionStorage).filter(k => k.startsWith("sb-") && k.endsWith("-auth-token"));
  for (const k of sessionKeys) sessionStorage.removeItem(k);
  if (remember) localStorage.setItem("centroar-remember", "yes");
  else localStorage.removeItem("centroar-remember");
}

export function supabase(): SupabaseClient {
  if (!configured || !url || !key) throw new Error("Configure as variáveis do Supabase.");
  if (!instance) instance = createClient(url, key, {
    auth: { storage: sessionStorageChoice, persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  return instance;
}
