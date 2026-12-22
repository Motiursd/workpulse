# Security Policy

## Supported Versions

Active security updates are provided for the current release line and `main` branch of WorkPulse.

| Version | Supported |
| ------- | --------- |
| 1.x (latest / `main`) | :white_check_mark: |
| 0.x (legacy) | :x: |

## Reporting a Vulnerability

Please do **not** report security vulnerabilities through public GitHub issues or pull requests.

- **Where to report:** Send a private email to `motiur0883@gmail.com` with the subject line `[SECURITY] WorkPulse Vulnerability Report`.
- **What to include:** Affected component or endpoint, steps to reproduce, request/response examples (without live secrets), and potential impact.
- **Response & updates:** Expect an initial acknowledgment within **48 hours** and status updates at least once every **5 business days** until resolved.
- **Accepted vs. declined reports:** Confirmed vulnerabilities are prioritized for remediation in a security patch or pull request before public disclosure. If a report is out of scope or cannot be reproduced, you will receive a brief explanation with the reasoning.

## Security Controls

- **Database:** PostgreSQL (`pg`) with parameterized queries (`$1`, `$2`) and `TIMESTAMPTZ` timestamps.
- **Authentication & Secrets:** Production startup fails fast if `JWT_SECRET` or `JWT_REFRESH_SECRET` is missing or shorter than 16 characters; refresh tokens use `HttpOnly` cookies with `SameSite` and `Secure` flags in production.
- **Token, OTP & Audit Persistence:** OTPs, password reset codes, revoked JWT `jti` entries, and audit logs are persisted in PostgreSQL with attempt limits and expiration checks.
- **Transport & Headers:** Helmet CSP/COOP headers, CORS origin allowlisting, same-origin checks for cookie-authenticated mutations, payload sanitization, and auth/write/API rate limiters.
