# WorkPulse — Quick Reference (File Map)

## Backend Auth, Routing & Database
- `server/middleware/rbac.js` — Permission System
- `server/routes/projectRoutes.js` — Project API
- `server/routes/taskRoutes.js` — Task API
- `server/routes/teamRoutes.js` — Team API
- `server/controllers/` — Database-backed CRUD
- `server/db.js` — Database Connection
- `server/tx.js` — Correct Transactions
- `server/app.js` — Auth, Routes, Security
- `server/db/schema.sql` — Database Model

## Frontend State, API & UI
- `src/context/AppContext.jsx` — Shared App State & API Integration
- `src/context/AuthContext.jsx` — Authentication State
- `src/services/apiClient.js` — Shared API Client
- `src/pages/Calendar.jsx` — Persistent Calendar
- `src/pages/Team.jsx` — Team Management
- `src/components/NotificationCenter.jsx` — Persistent Notifications
- `src/components/TeamCollaborationPanel.jsx` — Persistent Comments & Collaboration
- `src/styles/` — Design System

## Docs, QA & CI/CD
- `docs/` — Complete Documentation
- `tests/` — Automated Testing
- `.github/workflows/ci.yml` — Complete CI Pipeline
