# WorkPulse — Quick Reference (File Map)

## Backend Auth, Routing & Database
- `server/middleware/rbac.js` — Permission System
- `server/routes/projectRoutes.js` — Project API
- `server/routes/taskRoutes.js` — Task API
- `server/routes/teamRoutes.js` — Team API
- `server/routes/calendarRoutes.js` — Calendar API (added in `feat/testing-deployment-hardening`)
- `server/routes/notificationRoutes.js` — Notifications API (added in `feat/testing-deployment-hardening`)
- `server/routes/taskAttachmentRoutes.js` — Task attachments API (added in `feat/testing-deployment-hardening`)
- `server/routes/taskCommentRoutes.js` — Task comments API (added in `feat/testing-deployment-hardening`)
- `server/routes/searchRoutes.js` — Search API (updated in `feat/testing-deployment-hardening`)
- `server/controllers/` — Database-backed CRUD
- `server/db.js` — Database Connection
- `server/workpulse-db.js` — WorkPulse DB / schema bootstrap helper (updated in `feat/testing-deployment-hardening`)
- `server/tx.js` — Correct Transactions
- `server/app.js` — Auth, Routes, Security
- `server/db/schema.sql` — Database Model (includes `team_members` & notification fixes)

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
