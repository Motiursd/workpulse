# Security Policy - WorkPulse

## Supported Versions
Active development and security fixes are maintained on the `main` branch and latest release branches.

## Reporting a Vulnerability
Please do not open public GitHub issues for security vulnerabilities.
- Contact the repository maintainers privately via `motiur0883@gmail.com` (or repository security contact).
- Include reproduction steps, affected files/endpoints (`server/`, `src/`), and potential impact.
- Expect an initial acknowledgment within 72 hours.

## Security Controls in WorkPulse
- **JWT & Token Guards:** Production startup enforces explicit `ACCESS_TOKEN_SECRET` and `REFRESH_TOKEN_SECRET` values in `server/app.js` (no insecure fallback defaults).
- **Rate Limiting:** Route-level and app-level limiters (`authLimiter`, `apiLimiter`, `writeLimiter`) protect auth and mutating endpoints.
- **CORS & Origins:** Explicit allow-listing via `CORS_ORIGINS` and `CLIENT_URL`.
- **Database Security:** Parameterized PostgreSQL queries (`DATABASE_URL`), `bcrypt` password hashing (`BCRYPT_SALT_ROUNDS`), and role/permission guards (`server/middleware/securityGuards.js`).
- **Mock Mode Isolation:** Frontend mock fixtures remain strictly opt-in (`VITE_USE_MOCK=true`) and must not be enabled in production builds.
