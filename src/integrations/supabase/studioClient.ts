import { createClient, type User } from "@supabase/supabase-js";
import type { Database } from "./types";
import { brokeredPreviewStorage, type PreviewAuthStorage } from "./previewAuthStorage";

export const AUTH_STORAGE_KEY = "kahani-auth-token";
const PUBLIC_STORAGE_KEY = "kahani-public-anon";

function isNewSupabaseApiKey(value: string): boolean {
  return value.startsWith("sb_publishable_") || value.startsWith("sb_secret_");
}

function getSupabaseEnv() {
  const url = import.meta.env["VITE_SUPABASE_URL"] || process.env["SUPABASE_URL"];
  const key =
    import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] || process.env["SUPABASE_PUBLISHABLE_KEY"];

  if (!url || !key) {
    const missing = [
      ...(!url ? ["SUPABASE_URL"] : []),
      ...(!key ? ["SUPABASE_PUBLISHABLE_KEY"] : []),
    ];
    throw new Error(
      `Missing Supabase environment variable(s): ${missing.join(", ")}. Connect Supabase in Lovable Cloud.`,
    );
  }
  return { url: url.replace(/\/+$/, ""), key };
}

function projectRefFromUrl(supabaseUrl: string): string | undefined {
  try {
    const host = new URL(supabaseUrl).hostname;
    return host.split(".")[0] || undefined;
  } catch {
    return undefined;
  }
}

export function clearStaleAuthSession() {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    const url = import.meta.env["VITE_SUPABASE_URL"];
    const ref = url ? projectRefFromUrl(url) : undefined;
    if (ref) {
      localStorage.removeItem(`sb-${ref}-auth-token`);
    }
  } catch {
    /* ignore storage restrictions */
  }
}

function createSafeAuthStorage(): PreviewAuthStorage | undefined {
  if (typeof window === "undefined") return undefined;
  const base = brokeredPreviewStorage();
  if (!base) return undefined;

  return {
    getItem: async (key) => {
      try {
        const raw = await base.getItem(key);
        if (!raw) return null;
        try {
          JSON.parse(raw);
          return raw;
        } catch {
          await base.removeItem(key);
          return null;
        }
      } catch {
        return null;
      }
    },
    setItem: async (key, value) => {
      try {
        await base.setItem(key, value);
      } catch {
        /* ignore quota or blocked storage errors */
      }
    },
    removeItem: async (key) => {
      try {
        await base.removeItem(key);
      } catch {
        /* ignore */
      }
    },
  };
}

function createStudioFetch(
  supabaseUrl: string,
  supabaseKey: string,
  handleAuthRefresh: boolean,
): typeof fetch {
  return async (input, init) => {
    const headers = new Headers(
      typeof Request !== "undefined" && input instanceof Request ? input.headers : undefined,
    );
    if (init?.headers) {
      new Headers(init.headers).forEach((value, key) => headers.set(key, value));
    }

    if (
      isNewSupabaseApiKey(supabaseKey) &&
      headers.get("Authorization") === `Bearer ${supabaseKey}`
    ) {
      headers.delete("Authorization");
    }
    headers.set("apikey", supabaseKey);

    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const isRefresh =
      handleAuthRefresh &&
      url.includes("/auth/v1/token") &&
      url.includes("grant_type=refresh_token");

    try {
      const response = await fetch(input, { ...init, headers });
      if (
        isRefresh &&
        (response.status === 400 || response.status === 401 || response.status === 403)
      ) {
        clearStaleAuthSession();
        void _authSupabase?.auth.signOut({ scope: "local" }).catch(() => {});
      }
      return response;
    } catch (err) {
      if (isRefresh) {
        clearStaleAuthSession();
      }
      throw err;
    }
  };
}

function buildClient(withAuth: boolean) {
  const { url, key } = getSupabaseEnv();
  return createClient<Database>(url, key, {
    global: {
      fetch: createStudioFetch(url, key, withAuth),
    },
    auth: withAuth
      ? {
          storageKey: AUTH_STORAGE_KEY,
          storage: createSafeAuthStorage(),
          persistSession: true,
          autoRefreshToken: true,
        }
      : {
          storageKey: PUBLIC_STORAGE_KEY,
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
  });
}

let _publicSupabase: ReturnType<typeof buildClient> | undefined;
let _authSupabase: ReturnType<typeof buildClient> | undefined;

/** Auth-free Supabase client for public reads and public inquiry submissions. */
export const publicSupabase = new Proxy({} as ReturnType<typeof buildClient>, {
  get(_, prop, receiver) {
    if (!_publicSupabase) _publicSupabase = buildClient(false);
    return Reflect.get(_publicSupabase, prop, receiver);
  },
});

/** Authenticated Supabase client used strictly for admin/auth flows. */
export const supabase = new Proxy({} as ReturnType<typeof buildClient>, {
  get(_, prop, receiver) {
    if (!_authSupabase) _authSupabase = buildClient(true);
    return Reflect.get(_authSupabase, prop, receiver);
  },
});

export function getStoredSessionState(): "none" | "valid" | "expired" {
  if (typeof window === "undefined") return "none";
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return "none";
    const parsed = JSON.parse(raw) as { expires_at?: unknown; access_token?: unknown };
    if (!parsed || typeof parsed !== "object" || typeof parsed.access_token !== "string") {
      localStorage.removeItem(AUTH_STORAGE_KEY);
      return "none";
    }
    const expiresAt = typeof parsed.expires_at === "number" ? parsed.expires_at * 1000 : 0;
    if (!expiresAt || expiresAt <= Date.now() + 30_000) {
      return "expired";
    }
    return "valid";
  } catch {
    try {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    } catch {
      /* ignore */
    }
    return "none";
  }
}

export async function getSafeUser(): Promise<User | null> {
  try {
    const { data, error } = await supabase.auth.getUser();
    if (error) {
      const msg = error.message || "";
      if (
        error.status === 400 ||
        error.status === 401 ||
        error.status === 403 ||
        /refresh_token|invalid refresh token|session|jwt|expired/i.test(msg)
      ) {
        clearStaleAuthSession();
        await supabase.auth.signOut({ scope: "local" }).catch(() => {});
      }
      return null;
    }
    return data.user ?? null;
  } catch {
    clearStaleAuthSession();
    await supabase.auth.signOut({ scope: "local" }).catch(() => {});
    return null;
  }
}
