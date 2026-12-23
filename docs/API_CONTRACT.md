# WorkPulse REST & Live API Contract

- Base URL (local): http://localhost:5000/api
- Versioned aliases: /api/v1/projects, /api/v1/tasks, /api/v1/team
- Content-Type: application/json (except SSE stream endpoints)

## Authentication & Rate Limiting
- Protected routes expect a Bearer access token in the Authorization header (or HTTP-only cookie where configured).
- Rate limiters are applied at the app level: authLimiter (/api/auth), apiLimiter (/api), and writeLimiter on mutating routes.
- Unauthenticated requests to protected routes return 401 Unauthorized.

## Standard Response Envelope
Success:
{
  "success": true,
  "message": "Operation successful",
  "data": {}
}

Error / Not Found:
{
  "success": false,
  "error": "Error description"
}

## Core Endpoints

### 1. Auth (/api/auth)
- POST /api/auth/register - Register a new user account
- POST /api/auth/login - Authenticate and issue tokens
- POST /api/auth/refresh - Rotate or refresh access token
- POST /api/auth/logout - Invalidate session / clear auth cookies
- GET /api/auth/me - Return current authenticated user profile

### 2. Projects (/api/projects & /api/v1/projects)
- GET /api/projects - List accessible projects
- POST /api/projects - Create a project (PostgreSQL persisted)
- GET /api/projects/:id - Fetch single project details
- PATCH /api/projects/:id - Update project fields
- DELETE /api/projects/:id - Delete project

### 3. Tasks (/api/tasks & /api/v1/tasks)
- GET /api/tasks - List tasks (supports filtering)
- POST /api/tasks - Create a task
- PATCH /api/tasks/:id - Update task status, assignee, or metadata
- DELETE /api/tasks/:id - Delete a task

### 4. Team (/api/team & /api/v1/team)
- GET /api/team - List workspace/team members and roles

### 5. Search (/api/search)
- GET /api/search?q=<query> - Search across workspace entities (returns 200 with query and results array)

### 6. Live Presence & SSE (/api/live)
- POST /api/live/heartbeat - Record active user heartbeat
- GET /api/live/online-users - Return currently online users (requires auth -> 401 if unauthenticated)
- GET /api/live/stream - Server-Sent Events (SSE) stream for real-time updates

## Fallback Behavior
- Unknown /api/* paths are handled by apiNotFound ahead of SPA fallback routes.
