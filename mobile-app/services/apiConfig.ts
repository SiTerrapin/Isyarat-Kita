import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * Manajemen URL backend Isyarat Kita (3 lapisan terpisah, tidak saling menimpa):
 *
 * 1. DEFAULT_RENDER_URL  -> Link tetap Render Router (tidak pernah berubah / tidak disimpan).
 * 2. manualServerUrl     -> HANYA diisi saat user mengetik URL manual di menu Settings.
 * 3. cachedTunnelUrl     -> Hasil resolve sementara dari Render (`GET /get-url`), boleh dihapus kapan saja.
 *
 * Link trycloudflare.com hasil resolve TIDAK PERNAH disimpan sebagai manualServerUrl.
 */
export const DEFAULT_RENDER_URL = "https://isyarat-kita.onrender.com";
/** Alias kompatibilitas untuk kode lama. */
export const RENDER_ROUTER_URL = DEFAULT_RENDER_URL;

const MANUAL_URL_STORAGE_KEY = "@isyarat_kita:manual_server_url";
const CACHED_TUNNEL_STORAGE_KEY = "@isyarat_kita:cached_tunnel_url";
const ROUTER_FETCH_TIMEOUT_MS = 25000;

let manualServerUrl: string | null = null;
let cachedTunnelUrl: string | null = null;
let storageLoaded = false;
let storageLoadPromise: Promise<void> | null = null;
let inFlightRouterFetch: Promise<string> | null = null;

type UrlListener = (url: string) => void;
const urlListeners = new Set<UrlListener>();

function notifyListeners(url: string) {
  urlListeners.forEach((fn) => {
    try {
      fn(url);
    } catch {
      // Abaikan error listener individual
    }
  });
}

export function cleanBaseUrl(url: string): string {
  return (url || "")
    .trim()
    .replace(/\s+/g, "")
    .replace(/\/+$/, "")
    .replace(/\/(api\/)?health$/i, "");
}

function isValidHttpUrl(url: string | null | undefined): url is string {
  return Boolean(url && /^https?:\/\//i.test(url));
}

export function isDefaultRenderUrl(url: string | null | undefined): boolean {
  return cleanBaseUrl(url || "").toLowerCase() === DEFAULT_RENDER_URL.toLowerCase();
}

export function isTunnelUrl(url: string | null | undefined): boolean {
  return /\.trycloudflare\.com$/i.test(cleanBaseUrl(url || "").replace(/^https?:\/\//i, ""));
}

async function ensureStorageLoaded(): Promise<void> {
  if (storageLoaded) return;
  if (storageLoadPromise) return storageLoadPromise;

  storageLoadPromise = (async () => {
    try {
      const [[, savedManual], [, savedCache]] = await AsyncStorage.multiGet([
        MANUAL_URL_STORAGE_KEY,
        CACHED_TUNNEL_STORAGE_KEY,
      ]);
      const manual = savedManual ? cleanBaseUrl(savedManual) : "";
      const cache = savedCache ? cleanBaseUrl(savedCache) : "";
      manualServerUrl =
        isValidHttpUrl(manual) && !isDefaultRenderUrl(manual) ? manual : null;
      cachedTunnelUrl =
        isValidHttpUrl(cache) && !isDefaultRenderUrl(cache) ? cache : null;
    } catch {
      manualServerUrl = null;
      cachedTunnelUrl = null;
    } finally {
      storageLoaded = true;
      storageLoadPromise = null;
    }
  })();

  return storageLoadPromise;
}

export function subscribeApiBaseUrl(listener: UrlListener): () => void {
  urlListeners.add(listener);
  return () => {
    urlListeners.delete(listener);
  };
}

export function hasManualBaseUrl(): boolean {
  return Boolean(manualServerUrl);
}

export async function getManualBaseUrl(): Promise<string | null> {
  await ensureStorageLoaded();
  return manualServerUrl;
}

export function getCachedTunnelUrl(): string | null {
  return cachedTunnelUrl;
}

/**
 * Set manual override URL (misal http://192.168.1.6:8000 atau link trycloudflare.com yang diketik user).
 * Kirim `null` / string kosong / DEFAULT_RENDER_URL untuk kembali ke mode otomatis Render Router.
 */
export async function setManualBaseUrl(
  url: string | null
): Promise<string | null> {
  await ensureStorageLoaded();
  const cleaned = url ? cleanBaseUrl(url) : "";

  if (!isValidHttpUrl(cleaned) || isDefaultRenderUrl(cleaned)) {
    manualServerUrl = null;
    try {
      await AsyncStorage.removeItem(MANUAL_URL_STORAGE_KEY);
    } catch {
      // Abaikan error storage
    }
    return null;
  }

  manualServerUrl = cleaned;
  try {
    await AsyncStorage.setItem(MANUAL_URL_STORAGE_KEY, cleaned);
  } catch {
    // Abaikan error storage
  }
  notifyListeners(cleaned);
  return cleaned;
}

async function setCachedTunnelUrl(url: string | null): Promise<void> {
  cachedTunnelUrl = url;
  try {
    if (url) {
      await AsyncStorage.setItem(CACHED_TUNNEL_STORAGE_KEY, url);
    } else {
      await AsyncStorage.removeItem(CACHED_TUNNEL_STORAGE_KEY);
    }
  } catch {
    // Abaikan error storage
  }
}

/** Hapus cachedTunnelUrl dari memori & AsyncStorage (target kembali ke DEFAULT_RENDER_URL). */
export function resetCachedBaseUrl(): void {
  void setCachedTunnelUrl(null);
}

async function fetchTunnelUrlFromRender(): Promise<string> {
  if (inFlightRouterFetch) {
    return inFlightRouterFetch;
  }

  inFlightRouterFetch = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ROUTER_FETCH_TIMEOUT_MS);
    const endpoint = `${DEFAULT_RENDER_URL}/get-url`;
    try {
      console.log(`[API CONFIG] Resolve URL backend terbaru dari ${endpoint}`);
      const res = await fetch(endpoint, {
        method: "GET",
        headers: { Accept: "application/json", "Cache-Control": "no-cache" },
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`Render Router HTTP ${res.status}`);
      }
      const data = await res.json();
      const rawUrl =
        typeof data?.tunnel_url === "string"
          ? data.tunnel_url
          : typeof data?.url === "string"
          ? data.url
          : "";
      const cleaned = cleanBaseUrl(rawUrl);
      if (!isValidHttpUrl(cleaned) || isDefaultRenderUrl(cleaned)) {
        throw new Error("Render Router belum memiliki tunnel_url aktif.");
      }
      await setCachedTunnelUrl(cleaned);
      console.log(`[API CONFIG] URL backend aktif: ${cleaned}`);
      notifyListeners(cleaned);
      return cleaned;
    } catch (err: any) {
      console.warn(
        `[API CONFIG] Gagal resolve dari Render Router (${err?.message || err}). Memakai DEFAULT_RENDER_URL.`
      );
      // Jangan pakai cache lama yang kemungkinan sudah mati: kembali ke link default Render
      await setCachedTunnelUrl(null);
      notifyListeners(DEFAULT_RENDER_URL);
      return DEFAULT_RENDER_URL;
    } finally {
      clearTimeout(timer);
      inFlightRouterFetch = null;
    }
  })();

  return inFlightRouterFetch;
}

/**
 * Resolusi URL backend dengan prioritas:
 * 1. manualServerUrl (diketik user di Settings)
 * 2. cachedTunnelUrl (hasil resolve sementara dari Render)
 * 3. Resolve ulang dari DEFAULT_RENDER_URL (`GET /get-url`)
 */
export async function getApiBaseUrl(forceRefresh = false): Promise<string> {
  await ensureStorageLoaded();

  if (manualServerUrl) {
    return manualServerUrl;
  }

  if (cachedTunnelUrl && !forceRefresh) {
    return cachedTunnelUrl;
  }

  return fetchTunnelUrlFromRender();
}

/**
 * Dipanggil saat request ke URL aktif gagal (network/timeout/502/503/504/530).
 * Menghapus cachedTunnelUrl, kembali ke DEFAULT_RENDER_URL, lalu resolve ulang URL terbaru.
 * Mengembalikan URL baru, atau `null` bila sedang memakai manual override (tidak di-fallback otomatis).
 */
export async function recoverFromFailedBaseUrl(
  failedUrl: string
): Promise<string | null> {
  await ensureStorageLoaded();
  if (manualServerUrl) {
    return null;
  }
  console.log(
    `[API FALLBACK] URL ${failedUrl} gagal. Menghapus cachedTunnelUrl & resolve ulang dari ${DEFAULT_RENDER_URL}...`
  );
  await setCachedTunnelUrl(null);
  return fetchTunnelUrlFromRender();
}

/**
 * Inisialisasi saat app startup: muat storage, lalu bila tidak ada manual override,
 * selalu resolve ulang dari DEFAULT_RENDER_URL di background (cache lama hanya dipakai sementara).
 */
export async function initApiConfig(): Promise<{
  initialUrl: string;
  isManual: boolean;
  refreshPromise: Promise<string> | null;
}> {
  await ensureStorageLoaded();
  if (manualServerUrl) {
    return { initialUrl: manualServerUrl, isManual: true, refreshPromise: null };
  }
  const refreshPromise = fetchTunnelUrlFromRender();
  return {
    initialUrl: cachedTunnelUrl || DEFAULT_RENDER_URL,
    isManual: false,
    refreshPromise,
  };
}
