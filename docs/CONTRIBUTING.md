# Team Ownership & Contribution Guide

## 4-Member Role Split

| Member | Primary Focus | Ownership & Deliverables |
| :--- | :--- | :--- |
| **Member 1** | Frontend UI/UX, React, Dashboard | React Router, Context providers, forms, dashboards, loading/error states |
| **Member 2** | Backend API, Controllers, Services | Express routes, `server/app.js` middleware, validation, pagination/filtering |
| **Member 3** | PostgreSQL, Workspace Security, RBAC | Schema/migrations, `server/middleware/rbac.js`, isolation guards, audit checks |
| **Member 4** | Testing, CI/CD, Documentation, Integration | `npm run test:server`, E2E tests, GitHub Actions gate, docs & release prep |

## Branch & Pull Request Rules
1. Never push directly to `main`.
2. Branch from an up-to-date `main` using `feat/<scope>`, `fix/<scope>`, or `chore/<scope>`.
3. Open a Pull Request into `main` with clear scope, test output, and risk notes.
4. Require at least **1 peer code review** before merging.
5. Keep commits focused; avoid committing `.env`, credentials, or unrelated build artifacts.

## Local Test Verification (PowerShell)
```powershell
Get-Content .\.env | ForEach-Object {
  if ($_ -match '^\s*DATABASE_URL\s*=\s*(.+)$') {
    $env:DATABASE_URL =$matches[1].Trim().Trim('"').Trim("'")
  }
}
$env:NODE_ENV = "test"
npm run test:server
