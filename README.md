# WorkPulse

Full-stack project, task, and team collaboration platform built with React + Vite, Express, and PostgreSQL.

## Core Features
- Authentication & Security: JWT access/refresh tokens with production secret guards in server/app.js, RBAC permissions, rate limiters (authLimiter, apiLimiter, writeLimiter), and strict CORS allow-listing.
- Projects & Tasks: Full PostgreSQL-backed CRUD (GET, POST, PATCH, DELETE), milestones, sprints, dependencies, and subtasks.
- Real-Time & Search: Live presence heartbeat, online users endpoint, SSE stream (/api/live/*), and workspace search (/api/search).
- Mock Mode Isolation: Frontend mock data is strictly opt-in (VITE_USE_MOCK=true) and disabled by default.

## Tech Stack
- Frontend: React, Vite (src/)
- Backend: Node.js, Express (server/index.js entry point)
- Database: PostgreSQL (60 tables in server/db/schema.sql)

## Quick Setup
1. Install dependencies:
   npm install
2. Copy .env.example to .env and configure:
   - DATABASE_URL (PostgreSQL connection string)
   - CLIENT_URL and CORS_ORIGINS
   - ACCESS_TOKEN_SECRET and REFRESH_TOKEN_SECRET
3. Initialize schema (and optional permission seed):
   psql "$env:DATABASE_URL" -f server/db/schema.sql
   node server/db/seedPermissions.js
4. Start the backend server (server/index.js):
   npm start
5. Build the frontend for production:
   npm run build

## Documentation
- Database Schema (PostgreSQL): docs/DATABASE_SCHEMA.md
- REST & Live API Contract: docs/API_CONTRACT.md
- Software Requirements Specification (SRS): docs/SRS.md
- Security Policy: SECURITY.md
- Backup & Recovery Guide: docs/BACKUP_AND_RECOVERY.md
- Error Handling & Monitoring: docs/ERROR_MONITORING.md
