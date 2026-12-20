# Error Monitoring & Alerting

## Scope
- **Frontend (React/Vite):** Capture unhandled exceptions and promise rejections via Sentry (when `VITE_SENTRY_DSN` is set) plus Vercel runtime logs.
- **Backend (Node/Express):** Log structured errors with request ID, route, status code, and sanitized stack traces; forward critical 5xx errors to Sentry/log sink.

## Alerting & Triage
- Alert on spikes in HTTP 5xx responses, auth/RBAC failures, or DB connection errors.
- Attach the failing commit SHA and environment (`staging` / `production`) to bug issues.
