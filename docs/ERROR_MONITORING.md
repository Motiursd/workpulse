# Error Handling & Monitoring Guide - WorkPulse

## 1. Backend Error Architecture
- **Entry Point:** server/index.js (starts Express app from server/app.js).
- **API 404 Guard:** Unknown /api/* paths fall through to apiNotFound before SPA fallback routes.
- **Rate Limiting:** authLimiter (/api/auth), apiLimiter (/api), and writeLimiter on mutating routes return HTTP 429 when exceeded.
- **Auth & Security Guards:** Unauthenticated requests to protected endpoints (such as /api/live/online-users) return HTTP 401; production enforces explicit JWT secrets in server/app.js.

## 2. Database & Transaction Safety
- PostgreSQL connections are pooled via server/db.js using DATABASE_URL.
- Multi-step mutations use transactional helpers in server/tx.js to prevent partial writes.

## 3. Real-Time & Search Diagnostics
- GET /api/search?q=test -> expected 200 with JSON query and results array.
- GET /api/live/online-users -> expected 401 without a valid auth token.
- GET /api/live/stream -> SSE stream; monitor for disconnects, reconnect storms, or heartbeat gaps.

## 4. Operational Monitoring & Triage
- **Logs:** Capture stdout/stderr from npm start in hosting platforms (Railway, Render, Docker, or systemd) and correlate with build/deploy metadata (COMMIT_SHA, GIT_COMMIT_SHA, BUILD_TIMESTAMP).
- **Alerts to Configure:** 5xx error rate spikes, PostgreSQL connection pool exhaustion, repeated 401/429 bursts, and failed deployments.
- **First Response Steps:** Check /api/search health, verify DATABASE_URL reachability, confirm required env secrets are set, and review recent commits on main.
