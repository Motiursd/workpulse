const STORAGE_KEY = "workpulse_client_errors_v1";
const MAX_STORED = 25;
const DEDUP_WINDOW_MS = 5000;

let recentSignatures = new Map();
let installed = false;

function sanitizeText(input, maxLen = 500) {
  return String(input || "")
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, "Bearer [REDACTED]")
    .replace(/(password|token|secret|authorization)=[^&\s]+/gi, "$1=[REDACTED]")
    .slice(0, maxLen);
}

function readStoredErrors() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeStoredErrors(list) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(-MAX_STORED)));
  } catch {
    // ignore storage quota errors
  }
}

export function getTrackedErrors() {
  return readStoredErrors();
}

export function clearTrackedErrors() {
  writeStoredErrors([]);
}

export function reportError(error, context = {}) {
  try {
    const message = sanitizeText(
      error?.message || (typeof error === "string" ? error : "Unknown error"),
      400
    );
    const stack = sanitizeText(error?.stack || context.componentStack || "", 1500);
    const source = sanitizeText(context.source || "client", 80);
    const url = sanitizeText(window.location?.href || "", 200);
    const signature = `${source}:${message}`;
    const now = Date.now();

    const lastSeen = recentSignatures.get(signature) || 0;
    if (now - lastSeen < DEDUP_WINDOW_MS) {
      return;
    }
    recentSignatures.set(signature, now);

    const entry = {
      id: `${now}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date(now).toISOString(),
      source,
      message,
      stack,
      url,
      meta: context.meta || undefined,
    };

    const next = [...readStoredErrors(), entry];
    writeStoredErrors(next);

    // Best-effort backend ingest (non-blocking)
    if (typeof fetch === "function") {
      fetch("/api/client-errors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        keepalive: true,
        body: JSON.stringify(entry),
      }).catch(() => {});
    }
  } catch {
    // never throw from error tracker
  }
}

export function installGlobalErrorHandlers() {
  if (installed || typeof window === "undefined") return;
  installed = true;

  window.addEventListener("error", (event) => {
    reportError(event?.error || event?.message || "Window error", {
      source: "window.onerror",
      meta: {
        filename: event?.filename,
        lineno: event?.lineno,
        colno: event?.colno,
      },
    });
  });

  window.addEventListener("unhandledrejection", (event) => {
    const reason = event?.reason;
    reportError(reason || "Unhandled promise rejection", {
      source: "unhandledrejection",
    });
  });
}
