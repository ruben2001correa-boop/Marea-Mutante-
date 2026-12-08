export interface SafeJsonResult<T = Record<string, unknown>> {
  ok: boolean;
  status: number;
  data: T | null;
  error: string | null;
  isHtml: boolean;
}

function normalizeHttpOrigin(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return parsed.origin.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

/**
 * Resuelve la URL base del servidor (REST + WebSocket).
 * Prioridad:
 * 1) `window.__APP_SERVER_URL__` (inyectable en APK Capacitor / runtime).
 * 2) `import.meta.env.VITE_APP_SERVER_URL` (build-time para APK).
 * 3) `window.location.origin` (web desplegado en *.workers.dev o dev local).
 */
export function getAppServerOrigin(): string {
  if (typeof globalThis !== 'undefined') {
    const fromGlobal = normalizeHttpOrigin(
      (globalThis as { __APP_SERVER_URL__?: unknown }).__APP_SERVER_URL__
    );
    if (fromGlobal) return fromGlobal;
  }

  try {
    const fromEnv = normalizeHttpOrigin(import.meta.env?.VITE_APP_SERVER_URL);
    if (fromEnv) return fromEnv;
  } catch {
    // Ignore missing import.meta.env in non-Vite contexts
  }

  if (typeof window !== 'undefined' && window.location) {
    const proto = window.location.protocol;
    if ((proto === 'http:' || proto === 'https:') && window.location.origin && window.location.origin !== 'null') {
      return window.location.origin.replace(/\/+$/, '');
    }
  }

  return '';
}

/**
 * Convierte una ruta relativa (/api/...) en URL absoluta usando getAppServerOrigin().
 * Si ya es una URL http(s):// absoluta, la retorna intacta.
 */
export function resolveApiUrl(pathOrUrl: string): string {
  const trimmed = String(pathOrUrl || '').trim();
  if (!trimmed) return getAppServerOrigin() || '/';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  const origin = getAppServerOrigin();
  return origin ? `${origin}${normalizedPath}` : normalizedPath;
}

/**
 * Construye la URL WebSocket (`ws://` o `wss://`) para `/ws` (u otra ruta)
 * a partir del origen activo (`__APP_SERVER_URL__`, `VITE_APP_SERVER_URL` o `window.location`).
 */
export function resolveWsUrl(
  pathOrUrl = '/ws',
  queryParams?: Record<string, string | number | boolean | null | undefined>
): string {
  const trimmed = String(pathOrUrl || '/ws').trim() || '/ws';
  let baseWsUrl: string;

  if (/^wss?:\/\//i.test(trimmed)) {
    baseWsUrl = trimmed;
  } else if (/^https?:\/\//i.test(trimmed)) {
    baseWsUrl = trimmed.replace(/^https:\/\//i, 'wss://').replace(/^http:\/\//i, 'ws://');
  } else {
    const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
    const origin = getAppServerOrigin();
    if (origin) {
      const wsOrigin = origin.replace(/^https:\/\//i, 'wss://').replace(/^http:\/\//i, 'ws://');
      baseWsUrl = `${wsOrigin}${normalizedPath}`;
    } else if (typeof window !== 'undefined' && window.location?.host) {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      baseWsUrl = `${proto}//${window.location.host}${normalizedPath}`;
    } else {
      baseWsUrl = `ws://localhost:3000${normalizedPath}`;
    }
  }

  if (!queryParams) return baseWsUrl;
  try {
    const u = new URL(baseWsUrl);
    for (const [key, val] of Object.entries(queryParams)) {
      if (val !== undefined && val !== null && String(val) !== '') {
        u.searchParams.set(key, String(val));
      }
    }
    return u.toString();
  } catch {
    return baseWsUrl;
  }
}

/**
 * Lee una respuesta HTTP de forma segura evitando el clásico error
 * `Unexpected token '<', "<!doctype ... is not valid JSON` cuando un proxy,
 * caché o Service Worker devuelve una página HTML en lugar de JSON.
 */
export async function readJsonSafe<T = Record<string, unknown>>(
  res: Response
): Promise<SafeJsonResult<T>> {
  let raw = '';
  try {
    raw = await res.text();
  } catch {
    return {
      ok: false,
      status: res.status,
      data: null,
      error: `No se pudo leer la respuesta del servidor (HTTP ${res.status}).`,
      isHtml: false,
    };
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      ok: res.ok,
      status: res.status,
      data: null,
      error: res.ok ? null : `Respuesta vacía del servidor (HTTP ${res.status}).`,
      isHtml: false,
    };
  }

  const lower = trimmed.slice(0, 64).toLowerCase();
  const isHtml =
    lower.startsWith('<!doctype') ||
    lower.startsWith('<html') ||
    lower.startsWith('<head') ||
    lower.startsWith('<body') ||
    lower.startsWith('<');

  if (isHtml) {
    return {
      ok: false,
      status: res.status,
      data: null,
      error: `El servidor respondió en formato HTML en vez de JSON (HTTP ${res.status}).`,
      isHtml: true,
    };
  }

  try {
    const parsed = JSON.parse(trimmed) as T;
    return {
      ok: res.ok,
      status: res.status,
      data: parsed,
      error: res.ok
        ? null
        : typeof (parsed as { error?: unknown })?.error === 'string'
          ? String((parsed as { error: string }).error)
          : `Error del servidor (HTTP ${res.status}).`,
      isHtml: false,
    };
  } catch {
    return {
      ok: false,
      status: res.status,
      data: null,
      error: `Respuesta JSON inválida del servidor (HTTP ${res.status}).`,
      isHtml: false,
    };
  }
}

export async function fetchJsonSafe<T = Record<string, unknown>>(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<SafeJsonResult<T>> {
  try {
    const target =
      typeof input === 'string' && input.startsWith('/') && !input.startsWith('//')
        ? resolveApiUrl(input)
        : input;
    const res = await fetch(target, init);
    return await readJsonSafe<T>(res);
  } catch (err) {
    return {
      ok: false,
      status: 0,
      data: null,
      error: err instanceof Error ? err.message : 'Error de red al conectar con el servidor.',
      isHtml: false,
    };
  }
}

export async function fetchJsonWithTimeout<T = Record<string, unknown>>(
  input: RequestInfo | URL,
  init?: RequestInit,
  timeoutMs = 4500
): Promise<SafeJsonResult<T>> {
  const controller = new AbortController();
  const timerId =
    typeof globalThis.setTimeout === 'function'
      ? globalThis.setTimeout(() => controller.abort(), Math.max(800, timeoutMs))
      : null;
  try {
    const target =
      typeof input === 'string' && input.startsWith('/') && !input.startsWith('//')
        ? resolveApiUrl(input)
        : input;
    const res = await fetch(target, {
      ...init,
      signal: controller.signal,
    });
    return await readJsonSafe<T>(res);
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      status: 0,
      data: null,
      error: isAbort
        ? 'Tiempo de espera agotado al consultar el servicio en línea.'
        : err instanceof Error
          ? err.message
          : 'Sin conexión con el servidor.',
      isHtml: false,
    };
  } finally {
    if (timerId !== null && typeof globalThis.clearTimeout === 'function') {
      globalThis.clearTimeout(timerId);
    }
  }
}
