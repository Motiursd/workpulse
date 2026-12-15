# WorkPulse Deployment Guide

## 1. Overview

WorkPulse is a collaborative project and task management application
built with React, Vite, Node.js, Express and PostgreSQL.

This document describes the deployment procedure, environment
configuration, database initialization, application verification
and rollback process for the US-08 release.

## 2. Deployment Architecture

| Component | Technology |
|---|---|
| Frontend | React and Vite |
| Backend | Node.js and Express |
| Database | PostgreSQL |
| Hosting Platform | Railway |
| Authentication | JWT and Email OTP |
| Email Delivery | Resend API |
| Version Control | Git and GitHub |
| API Testing | Postman and Supertest |
| Automated Testing | Jest and Node.js Test Runner |

The Express server serves the compiled React frontend and handles
REST API requests through the same application domain.

## 3. Repository Information

- Repository: https://github.com/Motiursd/workpulse
- Default branch: `main`
- US-08 branch: `feat/us-08-live-deployment-docs`
- Feature: Live Deployment and Technical Documentation

## 4. Deployment Environments

| Environment | Purpose |
|---|---|
| Development | Local development and debugging |
| Staging | Integration testing and deployment verification |
| Production | Approved live release |

The staging environment uses a separate PostgreSQL database.

Existing production services must remain unchanged until the
staging deployment has been verified and approved by the team.

## 5. Prerequisites

- Node.js 24 LTS or a compatible version
- npm
- Git
- GitHub repository access
- Railway project access
- PostgreSQL database
- Configured email delivery service

## 6. Local Installation

For a new contributor, clone the repository.

```bash
git clone https://github.com/Motiursd/workpulse.git
cd workpulse
npm ci
```

Existing contributors can use their current repository.

Create a local `.env` file using `.env.example` as a template.

Configure the development database and authentication variables
before starting the application.

Start the backend server.

```bash
npm start
```

Start the frontend in a separate terminal.

```bash
npm run dev
```

Default development URLs:

| Service | URL |
|---|---|
| Frontend | http://localhost:5173 |
| Backend | http://localhost:5000 |
| Health Check | http://localhost:5000/health |
| API Health Check | http://localhost:5000/api/health |

## 7. Environment Variables

Configure the following variables in the Railway application
service for the staging deployment.

### Application Configuration

| Variable | Required Value |
|---|---|
| NODE_ENV | production |
| CLIENT_URL | HTTPS staging origin |
| CORS_ORIGINS | HTTPS staging origin |
| PORT | Provided by Railway |

Use the application origin without a trailing slash.

### Frontend Configuration

| Variable | Value |
|---|---|
| VITE_API_BASE_URL | /api |
| VITE_API_URL | HTTPS staging origin |
| VITE_USE_MOCK | false |
| VITE_LIVE_WORKSPACE | true |

Frontend variables must be configured before building the application.

### Database Configuration

| Variable | Description |
|---|---|
| DATABASE_URL | PostgreSQL connection string |

Use a Railway reference variable to connect the PostgreSQL service.

```env
DATABASE_URL=${{Postgres.DATABASE_URL}}
```

Replace `Postgres` with the actual database service name if it differs.

### Authentication Configuration

| Variable | Description |
|---|---|
| JWT_SECRET | Random access token signing secret |
| JWT_REFRESH_SECRET | Separate refresh token signing secret |
| WORKPULSE_DEMO | true |
| DEMO_EMAILS | Comma-separated invited email addresses |
| ADMIN_EMAILS | Comma-separated administrator email addresses |

Both JWT signing secrets must contain at least 32 characters
and must have different values.

Administrator email addresses should also be included in
the invited email list.

### Email Configuration

| Variable | Description |
|---|---|
| RESEND_API_KEY | Email service API key |
| MAIL_FROM | Authorized sender email address |

The staging application uses email OTP verification.

### Optional AI Configuration

| Variable | Description |
|---|---|
| AI_ENABLED | Enable or disable AI integration |
| AI_API_KEY | Server-side API key |
| AI_API_URL | AI provider endpoint |
| AI_MODEL | Selected AI model |

Keep `AI_ENABLED=false` until the AI provider is configured.

## 8. Railway Deployment

### Step 1 — Select the Environment

Open the Railway project and select the `staging` environment.

### Step 2 — Provision PostgreSQL

Add a PostgreSQL service to the staging environment.

Confirm that the database service is available before running
the migration.

### Step 3 — Connect the Application

Connect the WorkPulse GitHub repository and select the
US-08 feature branch.

Verify the selected branch and commit before deployment.

### Step 4 — Configure Deployment Settings

| Setting | Value |
|---|---|
| Root Directory | Repository root |
| Build Command | npm run build |
| Pre-deploy Command | node ops/migrate.mjs |
| Start Command | npm start |
| Health Check Path | /health |
| Replicas | 1 |

The build command generates the production frontend in `dist/`.

The start command launches the Express application through
`server/index.js`.

A single replica is used because temporary OTP verification
state is stored in application memory.

### Step 5 — Configure Environment Variables

Add the variables described in Section 7.

Review all configuration values before deployment.

### Step 6 — Configure Public Networking

Generate a Railway HTTPS domain for the application service.

Set `CLIENT_URL`, `CORS_ORIGINS` and `VITE_API_URL` to the
generated staging origin.

Rebuild the application after changing frontend variables.

## 9. Database Initialization

The database migration script is located at:

```text
ops/migrate.mjs
```

Migration command:

```bash
node ops/migrate.mjs
```

The migration reads the PostgreSQL schema from:

```text
server/db/schema.sql
```

Required migration flags:

```env
WORKPULSE_DEMO=true
VITE_LIVE_WORKSPACE=true
VITE_USE_MOCK=false
VITE_API_BASE_URL=/api
```

The migration initializes and verifies the following tables:

- users
- projects
- tasks
- team_members
- demo_workspace

Expected successful output:

```text
SCHEMA_OK users projects tasks team_members demo_workspace
```

The migration uses a database transaction and rolls back
schema changes if an SQL operation fails.

## 10. Data Persistence

User authentication records are stored in PostgreSQL.

The US-08 live workspace stores projects, tasks and team
members in the `demo_workspace` table using a JSONB payload.

A revision number provides optimistic concurrency control.

Conflicting workspace updates return HTTP 409 so the client
can refresh the workspace before retrying.

The normalized project, task and team tables are initialized
for future database integration.

The current migration does not import existing MySQL data.

## 11. Automated Testing

Run the following commands from the repository root.

### Backend Tests

```bash
npm run test:server
```

### API Integration Tests

```bash
npm run test:be05
```

### Unit and API Coverage Tests

```bash
npm run test:us07
```

### Regression Tests

```bash
npm run test:regression
```

### Production Build

```bash
npm run build
```

Review failed tests and resolve deployment-related issues
before releasing application changes.

## 12. Health Check Verification

The backend provides two database-aware health endpoints.

```http
GET /health
GET /api/health
```

Expected HTTP status:

```text
200 OK
```

Expected JSON response:

```json
{
  "status": "ok",
  "database": "connected"
}
```

A database connection failure returns HTTP 500.

## 13. Deployment Smoke Testing

Run the automated deployment verification script using the
actual staging application URL.

```bash
node ops/check.mjs https://your-staging-domain.up.railway.app
```

The script verifies:

- Backend health endpoint
- PostgreSQL connectivity
- API health endpoint
- Frontend homepage
- Login page
- Registration page
- Projects page
- Compiled JavaScript bundle availability
- Absence of the local API URL in the checked bundle
- Rejection of unauthenticated project requests

Expected final output:

```text
SMOKE_OK
```

## 14. Manual Acceptance Testing

Complete the following checks after deployment.

- [ ] Application loads over HTTPS.
- [ ] Database health checks return HTTP 200.
- [ ] Invited users can register.
- [ ] Email verification codes are delivered.
- [ ] Users can sign in and sign out.
- [ ] Project creation and updates work.
- [ ] Task creation and status updates work.
- [ ] Team member management works.
- [ ] Unauthorized requests are rejected.
- [ ] Administrator permissions are enforced.
- [ ] Workspace data survives a page refresh.
- [ ] Workspace data survives an application restart.
- [ ] Direct navigation to frontend routes works.
- [ ] Automated smoke testing passes.

## 15. Security Considerations

- Keep environment secrets outside the Git repository.
- Never commit the local `.env` file.
- Store application secrets in Railway environment variables.
- Use separate access and refresh token secrets.
- Restrict cross-origin requests to approved origins.
- Keep API keys and database credentials on the server.
- Never expose secrets through VITE-prefixed variables.
- Use HTTPS for authentication and OTP verification.
- Restrict staging access to invited users.
- Keep production and staging databases separate.

## 16. Troubleshooting

| Problem | Recommended Action |
|---|---|
| Database connection failure | Verify the PostgreSQL service and DATABASE_URL |
| Migration failure | Review pre-deploy logs and required staging flags |
| Frontend cannot reach API | Verify VITE_API_BASE_URL and rebuild |
| CORS error | Verify CLIENT_URL and CORS_ORIGINS |
| OTP delivery failure | Check Resend credentials and sender configuration |
| HTTP 401 | Verify the authentication session |
| HTTP 403 | Check the invited email list and user permissions |
| Workspace HTTP 409 | Refresh the workspace before retrying |
| Missing frontend assets | Verify the build command and dist directory |
| Application startup failure | Review Railway deployment logs |

## 17. Rollback Procedure

If a deployment introduces a critical regression:

1. Identify the affected deployment.
2. Review application and migration logs.
3. Locate the last successful deployment.
4. Restore the previous deployment using Railway rollback.
5. Verify database compatibility with the restored application.
6. Repeat health checks and smoke tests.
7. Document the incident and corrective action.

Application rollback does not automatically reverse database
changes. Database recovery must be handled separately.

## 18. Deployment Evidence

Update this section after successful deployment verification.

| Item | Status |
|---|---|
| Deployment platform | Railway |
| Staging environment | Created |
| Staging application URL | Pending |
| PostgreSQL deployment | Pending verification |
| Database migration | Pending verification |
| Backend health check | Pending verification |
| Frontend verification | Pending verification |
| Authentication verification | Pending verification |
| Data persistence verification | Pending verification |
| Smoke test | Pending verification |
| Production release approval | Pending |

## 19. Related Documentation

- [Project README](../README.md)
- [Software Requirements Specification](SRS.md)
- [Database Schema](DATABASE_SCHEMA.md)
- [API Documentation](API_CONTRACT.md)
- [UML and ER Diagrams](UML_ER.md)
- [Environment Configuration](../.env.example)

## 20. Technical References

- [Railway Documentation](https://docs.railway.com/)
- [PostgreSQL Documentation](https://www.postgresql.org/docs/)
- [Node.js Documentation](https://nodejs.org/docs/latest/api/)
- [Express Documentation](https://expressjs.com/)
- [Vite Documentation](https://vite.dev/)
- [Resend Documentation](https://resend.com/docs/)