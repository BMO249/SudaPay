/* One small fetch wrapper for every API call.
   - adds "Authorization: Bearer <token>" when logged in
   - turns every error into an ApiError with the server's error code
   - stops waiting after 20 seconds
   In development Vite forwards /api to the FastAPI server (see vite.config.ts).
   In production VITE_API_URL points to the deployed backend. */

export const API_BASE: string = (import.meta.env.VITE_API_URL as string | undefined) ?? "/api/v1";
const TIMEOUT_MS = 20_000;

export class ApiError extends Error {
  code: string;
  status: number;
  extra: Record<string, unknown>;
  fields: { field: string; message: string }[];

  constructor(code: string, message: string, status: number, extra: Record<string, unknown> = {}) {
    super(message);
    this.code = code;
    this.status = status;
    this.extra = extra;
    this.fields = (extra.fields as ApiError["fields"]) ?? [];
  }
}

let token: string | null = null;
let onSessionExpired: (() => void) | null = null;

export function setToken(t: string | null) {
  token = t;
}
export function setSessionExpiredHandler(fn: (() => void) | null) {
  onSessionExpired = fn;
}

type Options = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  signal?: AbortSignal;
};

export async function api<T>(path: string, opts: Options = {}): Promise<T> {
  const url = new URL(API_BASE + path, window.location.origin);
  for (const [k, v] of Object.entries(opts.query ?? {})) {
    if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v));
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort("timeout"), TIMEOUT_MS);
  opts.signal?.addEventListener("abort", () => controller.abort(opts.signal?.reason));

  let res: Response;
  try {
    res = await fetch(url, {
      method: opts.method ?? (opts.body === undefined ? "GET" : "POST"),
      headers: {
        Accept: "application/json",
        ...(opts.body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      signal: controller.signal,
    });
  } catch (e) {
    if (opts.signal?.aborted) throw e; // the caller cancelled: not an error to show
    const timedOut = controller.signal.reason === "timeout";
    throw new ApiError(timedOut ? "TIMEOUT" : "NETWORK_ERROR", "Network error", 0);
  } finally {
    clearTimeout(timer);
  }

  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);

  if (!res.ok) {
    const err = data?.error ?? {};
    const { code = "HTTP_ERROR", message = res.statusText, ...extra } = err;
    if (res.status === 401 && token && (code === "SESSION_EXPIRED" || code === "UNAUTHORIZED")) {
      onSessionExpired?.();
    }
    // the owner switched on maintenance: the whole app shows one clear screen
    if (res.status === 503 && code === "MAINTENANCE") window.dispatchEvent(new Event("sp:maintenance"));
    throw new ApiError(code, message, res.status, extra);
  }
  return data as T;
}

/** A unique id for one payment, so a retry cannot pay twice (backend client_ref). */
export function newClientRef(): string {
  // randomUUID only exists on HTTPS / localhost; getRandomValues works everywhere
  if (typeof crypto.randomUUID === "function" && window.isSecureContext) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
