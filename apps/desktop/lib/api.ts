export const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

const HEALTH_CHECK_TIMEOUT_MS = 5_000;

/** Host that answered the last successful health check (localhost vs 127.0.0.1 on Windows). */
let resolvedApiOrigin: string | null = null;

function normalizeApiOrigin(base: string): string {
  return base.replace(/\/$/, "");
}

function apiOriginCandidates(): string[] {
  const primary = normalizeApiOrigin(API_BASE);
  const alt =
    primary.includes("://localhost:")
      ? primary.replace("://localhost:", "://127.0.0.1:")
      : primary.includes("://127.0.0.1:")
        ? primary.replace("://127.0.0.1:", "://localhost:")
        : null;
  return alt ? Array.from(new Set([primary, alt])) : [primary];
}

/** Use for all API requests after a successful check (or primary URL before first check). */
export function getApiOrigin(): string {
  return resolvedApiOrigin ?? normalizeApiOrigin(API_BASE);
}

/** Shown in UI (may differ from env after a successful probe). */
export function getDisplayedApiBase(): string {
  return getApiOrigin();
}

/** Quick probe — tries primary URL then localhost/127.0.0.1 alternate (one round, no loop). */
export async function checkApiReachable(): Promise<boolean> {
  resolvedApiOrigin = null;
  for (const origin of apiOriginCandidates()) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), HEALTH_CHECK_TIMEOUT_MS);
    try {
      const res = await fetch(`${origin}/`, { method: "GET", signal: controller.signal });
      if (res.ok) {
        resolvedApiOrigin = origin;
        return true;
      }
    } catch {
      /* try next candidate */
    } finally {
      clearTimeout(timeoutId);
    }
  }
  return false;
}

export async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetchApi(path, options);
  return parseApiResponse<T>(res);
}

export async function apiOptional<T>(
  path: string,
  options?: RequestInit,
  acceptedStatuses: number[] = [404]
): Promise<T | null> {
  const res = await fetchApi(path, options);

  if (acceptedStatuses.includes(res.status)) {
    return null;
  }

  return parseApiResponse<T>(res);
}

export function apiUrl(path: string) {
  return `${getApiOrigin()}${path}`;
}

const FETCH_TIMEOUT_MS = 30_000; // 30s for general API
const UPLOAD_TIMEOUT_MS = 120_000; // 2 min for file imports
/** Shell, progress, library book — should stay responsive. */
const READER_LIGHT_TIMEOUT_MS = 180_000; // 3 min
/**
 * Full PDF/EPUB extraction + segment materialization (/content and /segments).
 * Large books routinely exceed 3 minutes on a cold index.
 */
const READER_EXTRACTION_TIMEOUT_MS = 1_200_000; // 20 min

function isBooksHeavyReaderPath(path: string): boolean {
  if (!path.includes("/books/")) return false;
  return path.includes("/content") || path.includes("/segments");
}

async function fetchApi(path: string, options?: RequestInit): Promise<Response> {
  const isFormData = options?.body instanceof FormData;
  const isUpload =
    isFormData ||
    (typeof options?.body === "string" && (path.includes("/import") || path.includes("/import-path")));
  const isReaderLightFetch =
    path.includes("/progress") ||
    path.includes("/shell") ||
    /\/library\/books\/[^/]+\/?$/.test(path);
  const isHeavyReaderFetch = isBooksHeavyReaderPath(path);
  const timeoutMs = isUpload
    ? UPLOAD_TIMEOUT_MS
    : isHeavyReaderFetch
      ? READER_EXTRACTION_TIMEOUT_MS
      : isReaderLightFetch
        ? READER_LIGHT_TIMEOUT_MS
        : FETCH_TIMEOUT_MS;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${getApiOrigin()}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        ...(isFormData ? {} : { "Content-Type": "application/json" }),
        ...(options?.headers || {}),
      },
    });
    return res;
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      const hint = isUpload
        ? "Large files may need more time."
        : isHeavyReaderFetch
          ? "Indexing this book is still running. Wait and try again, or keep the reader open while the backend finishes."
          : isReaderLightFetch
            ? "The API took too long to respond. Check that the backend is running at " + getApiOrigin() + "."
            : "Is the backend running at " + getApiOrigin() + "?";
      throw new Error(`Request timed out after ${timeoutMs / 1000}s. ${hint}`);
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function parseApiResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let message = `API error ${res.status}`;

    try {
      const body = await res.json();

      if (body?.detail) {
        if (typeof body.detail === "string") {
          message = body.detail;
        } else if (Array.isArray(body.detail)) {
          const parts = body.detail
            .map((issue: { msg?: string; loc?: string[] }) =>
              [issue.loc?.slice(1).join("."), issue.msg].filter(Boolean).join(": ")
            )
            .filter(Boolean);
          message = parts.length ? parts.join("; ") : message;
        }
      } else if (body?.message) {
        message = body.message;
      }
    } catch {
      // body was not JSON — keep the generic message
    }

    throw new Error(message);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return res.json();
}
