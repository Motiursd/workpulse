# WorkPulse REST API Contract

## 1. Overview

WorkPulse provides REST APIs for authentication, project management,
task management, team management, AI assistance and service health monitoring.

The backend is implemented using Node.js and Express.
The US-08 deployment supports PostgreSQL-backed persistence.

## 2. Base URLs

| Environment | Base URL |
|---|---|
| Local Development | http://localhost:5000/api |
| Railway Staging | https://<staging-domain>/api |
| Deployed Frontend | /api |

Replace the staging domain with the assigned Railway public domain.

## 3. Request Headers

| Header | Value |
|---|---|
| Content-Type | application/json |
| Authorization | Bearer <accessToken> |
| Accept | application/json |

Protected endpoints require a valid access token in demo mode.

The server returns an X-Request-Id header for request tracking.

## 4. Standard Response Format

### Successful response

Workspace and AI endpoints use the following response structure.

```json
{
  "success": true,
  "message": "Operation successful",
  "data": {}
}
```

### Error response

```json
{
  "success": false,
  "message": "Project not found",
  "data": null
}
```

Authentication, access control and health endpoints use separate
response formats documented below.

## 5. Health Check API

| Method | Endpoint | Description |
|---|---|---|
| GET | /health | Check server and database connectivity |
| GET | /api/health | Check API and database connectivity |

Both endpoints execute a database connectivity query.

### Successful response

HTTP 200

```json
{
  "status": "ok",
  "database": "connected"
}
```

### Database failure

HTTP 500

```json
{
  "status": "error",
  "error": "DB error"
}
```

## 6. Authentication API

| Method | Endpoint | Description |
|---|---|---|
| POST | /api/auth/send-otp | Send email verification code |
| POST | /api/auth/verify-otp | Verify email verification code |
| POST | /api/auth/register | Register an account |
| POST | /api/auth/login | Authenticate a user |
| POST | /api/auth/google | Google authentication |
| POST | /api/auth/refresh | Refresh an authenticated session |
| POST | /api/auth/logout | Invalidate the supplied refresh token |
| GET | /api/auth/me | Retrieve the authenticated user |

### 6.1 Request verification code

POST `/api/auth/send-otp`

```json
{
  "email": "member@example.com",
  "purpose": "register"
}
```

Supported purposes are `register` and `signin`.

For password-based sign-in, include the password when requesting
the sign-in code.

The verification code expires after five minutes.

### 6.2 Verify email

POST `/api/auth/verify-otp`

```json
{
  "email": "member@example.com",
  "code": "<six-digit-code>"
}
```

In demo mode, successful verification sets an HTTP-only,
secure proof cookie.

The client must retain the cookie for registration or login.

### 6.3 Register

POST `/api/auth/register`

```json
{
  "name": "Demo Member",
  "email": "member@example.com",
  "password": "<user-password>"
}
```

Successful registration returns HTTP 201.

### 6.4 Login

POST `/api/auth/login`

```json
{
  "email": "member@example.com",
  "password": "<user-password>"
}
```

Successful login returns HTTP 200.

### 6.5 Authentication response

```json
{
  "ok": true,
  "user": {
    "id": "<user-id>",
    "name": "Demo Member",
    "email": "member@example.com",
    "role": "member"
  },
  "accessToken": "<access-token>",
  "refreshToken": "<refresh-token>"
}
```

### 6.6 Refresh and logout

POST `/api/auth/refresh`

POST `/api/auth/logout`

```json
{
  "refreshToken": "<refresh-token>"
}
```

Access tokens expire after 24 hours.
Refresh tokens expire after seven days.

### 6.7 Demo authentication rules

- Only invited email addresses are accepted.
- Registration and login require email verification.
- Google authentication is disabled in demo mode.
- Administrative permissions are determined by server configuration.
- Authentication errors may return an error field.

```json
{
  "error": "Login required"
}
```

## 7. Projects API

| Method | Endpoint | Description |
|---|---|---|
| GET | /api/projects | Retrieve projects |
| GET | /api/projects/:id | Retrieve a project |
| POST | /api/projects | Create a project |
| PATCH | /api/projects/:id | Update a project |
| DELETE | /api/projects/:id | Delete a project |

### Create project

POST `/api/projects`

```json
{
  "name": "WorkPulse Development",
  "category": "Software",
  "lead": "Demo Member",
  "description": "Develop the WorkPulse application",
  "progress": 25,
  "status": "In Progress",
  "deadline": "2026-12-31"
}
```

### Validation rules

- Project name is required.
- Project name supports up to 150 characters.
- Progress must be an integer between 0 and 100.
- Deadline uses YYYY-MM-DD format or an empty string.
- Supported statuses are Planning, Active, In Progress,
  On Hold and Completed.
- Completed projects automatically receive 100 percent progress.

### Update project

PATCH `/api/projects/:id`

```json
{
  "progress": 75
}
```

Deleting a project also removes its associated tasks.

## 8. Tasks API

| Method | Endpoint | Description |
|---|---|---|
| GET | /api/tasks | Retrieve tasks |
| GET | /api/tasks/:id | Retrieve a task |
| POST | /api/tasks | Create a task |
| PATCH | /api/tasks/:id | Update a task |
| DELETE | /api/tasks/:id | Delete a task |

### Create task

POST `/api/tasks`

```json
{
  "title": "Complete API documentation",
  "projectId": "<existing-project-id>",
  "description": "Document the REST endpoints",
  "assignee": "Demo Member",
  "priority": "High",
  "status": "Todo",
  "dueDate": "2026-12-18"
}
```

### Validation rules

- Task title is required.
- Task title supports up to 180 characters.
- An existing project ID or a uniquely matching project name is required.
- Supported priorities are Low, Medium and High.
- Supported statuses are Todo, In Progress and Completed.
- Due dates use YYYY-MM-DD format or an empty string.

### Complete task

PATCH `/api/tasks/:id`

```json
{
  "status": "Completed"
}
```

## 9. Team API

| Method | Endpoint | Description |
|---|---|---|
| GET | /api/team | Retrieve team members |
| GET | /api/team/:id | Retrieve a team member |
| POST | /api/team | Create a team member |
| PATCH | /api/team/:id | Update a team member |
| DELETE | /api/team/:id | Delete a team member |

### Create team member

POST `/api/team`

```json
{
  "name": "Demo Member",
  "email": "member@example.com",
  "role": "Backend Developer",
  "department": "Engineering",
  "status": "Active",
  "activeTasks": 3
}
```

### Validation rules

- Name and email are required.
- Email addresses must be valid and unique within the team.
- Supported statuses are Active and On Leave.
- Active task count must be a non-negative safe integer.

Team membership records are separate from authentication accounts.

## 10. Pagination, Search, Filtering and Sorting

Projects, tasks and team list endpoints support query parameters.

| Parameter | Description |
|---|---|
| page | Positive page number |
| limit | Number of records between 1 and 100 |
| search | Case-insensitive text search |
| sortBy | Supported sorting field |
| order | asc or desc |

When pagination is requested, the default page is 1 and
the default limit is 10.

Without page and limit parameters, all matching records are returned.

The order parameter requires sortBy.

### Supported filters

| Resource | Filters |
|---|---|
| Projects | status, category, lead |
| Tasks | status, projectId, priority, assignee |
| Team | status, role, department |

### Supported sorting fields

| Resource | Fields |
|---|---|
| Projects | name, category, lead, status, progress, deadline, updatedAt |
| Tasks | title, status, priority, project, assignee, dueDate, updatedAt |
| Team | name, email, role, department, status, activeTasks, updatedAt |

### Example requests

```http
GET /api/projects?page=1&limit=10
GET /api/projects?search=WorkPulse
GET /api/projects?sortBy=progress&order=desc
GET /api/tasks?priority=High
GET /api/tasks?status=In%20Progress
GET /api/tasks?sortBy=dueDate&order=asc
GET /api/team?department=Engineering
GET /api/team?status=Active&page=1&limit=5
```

### Paginated response example

```json
{
  "success": true,
  "message": "Projects fetched",
  "data": [],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 0,
    "totalPages": 0
  }
}
```

Unsupported query parameters return HTTP 400.

## 11. AI Assistance API

POST `/api/ai/assist`

### Request

```json
{
  "prompt": "Suggest a project development plan",
  "context": "WorkPulse"
}
```

### Validation rules

- Prompt is required.
- Prompt supports up to 2000 characters.
- Context supports up to 120 characters.
- The default context is WorkPulse.
- API provider credentials are managed by the backend.

### Fallback response

```json
{
  "success": true,
  "message": "Fallback response",
  "data": {
    "reply": "AI is unavailable. Try listing the goal, next task, owner and deadline.",
    "fallback": true,
    "reason": "not_configured"
  }
}
```

The service provides a fallback response when the AI provider
is unavailable or unconfigured.

## 12. HTTP Status Codes

| Code | Meaning |
|---|---|
| 200 | Successful operation |
| 201 | Resource created |
| 400 | Invalid request or validation failure |
| 401 | Authentication required or invalid credentials |
| 403 | Permission denied |
| 404 | Resource or API route not found |
| 409 | Duplicate record or workspace revision conflict |
| 413 | Request body too large |
| 415 | Unsupported encoding |
| 429 | Request rate limit exceeded |
| 500 | Internal server or database error |
| 503 | Service temporarily unavailable |

## 13. API Rate Limits

| Endpoint | Limit per client IP |
|---|---|
| General /api routes | 120 requests per minute |
| AI assistance | 8 requests per 60 seconds |
| Send OTP in demo mode | 5 requests per minute |
| Verify OTP in demo mode | 10 requests per minute |

The maximum JSON request body size is 1 MB.

## 14. Access Control

When WORKPULSE_DEMO=true, workspace access follows these rules.

| Operation | Guest | Invited Member | Invited Admin |
|---|---|---|---|
| Health check | Allowed | Allowed | Allowed |
| Read workspace | Denied | Allowed | Allowed |
| Create records | Denied | Allowed | Allowed |
| Update records | Denied | Allowed | Allowed |
| Delete records | Denied | Denied | Allowed |
| AI assistance | Denied | Allowed | Allowed |

Protected requests require a valid access token.

## 15. Database Persistence

The US-08 demo configuration uses PostgreSQL.

- Authentication accounts are stored in the users table.
- Workspace records are stored in the demo_workspace JSONB payload.
- A revision number protects concurrent workspace updates.
- Conflicting writes return HTTP 409.
- Clients should reload the workspace before retrying a conflicting update.

Outside demo mode, workspace records use in-memory storage.

## 16. Automated Testing

Run the following commands from the repository root.

```bash
npm run test:server
npm run test:be05
npm run test:us07
npm run test:regression
npm run build
```

### Deployment verification

```bash
node ops/check.mjs https://<staging-domain>
```

Replace the placeholder with the deployed staging URL.

The verification script checks database health, frontend routes,
the production JavaScript bundle and unauthenticated workspace access.

## 17. Related Documentation

- [Project README](../README.md)
- [Software Requirements Specification](SRS.md)
- [Database Schema](DATABASE_SCHEMA.md)
- [UML and ER Diagrams](UML_ER.md)
- [Deployment Guide](DEPLOYMENT.md)
- [Postman Collection](WorkPulse.postman_collection.json)