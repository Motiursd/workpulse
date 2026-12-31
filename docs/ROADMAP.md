# WorkPulse Master Roadmap

## Phase 1 — Security & Core Fix
- [x] Workspace Isolation (`x-workspace-id` + `requireWorkspaceMember`)
- [x] Project CRUD Security (`minRole: 'admin'` + ownership checks)
- [x] Task CRUD Security (workspace scoping + role checks)
- [ ] Team Member Access Control (DB-backed membership & role enforcement across all routes)
- [ ] Search Access Control (workspace/header mismatch & scope validation)
- [ ] SSL Certificate Verification (strict TLS/HTTPS enforcement in production)
- [ ] Environment Configuration (`.env` validation, no committed secrets, clean test env loader)
- [ ] Remove Hardcoded Admin Email (remove fallback/seed credentials, move to env/DB)

## Phase 2 — Core Product
- [ ] Workspace Member Invitation (invite link/email, accept/revoke flow, pending state)
- [ ] Complete Project Management (archive, templates, metadata, status transitions)
- [ ] Complete Task Management (priorities, labels, assignees, bulk actions, filters)
- [ ] Persistent Comments & Attachments (DB storage, permissions, safe upload validation)
- [ ] Persistent Notifications (read/unread state, mark-all-read, workspace filtering)
- [ ] Calendar Integration (due dates, milestones, iCal/sync support)
- [ ] Global Search (projects, tasks, members, docs with RBAC filtering)

## Phase 3 — Advanced Management
- [ ] Gantt Chart (timeline view, date resizing, progress bars)
- [ ] Task Dependencies (blocks/blocked-by validation, cycle prevention)
- [ ] Sprint & Backlog (sprint planning, velocity, carry-over)
- [ ] Milestones (target dates, completion tracking)
- [ ] Time Tracking (timers, manual logs, billable vs non-billable)
- [ ] Workload Management (capacity per member, overload warnings)
- [ ] Project Health Score (schedule, scope, overdue & blocker signals)

## Phase 4 — Collaboration & AI
- [ ] Real-Time Chat (workspace channels, reconnection handling)
- [ ] Direct Messages (1:1 threads, read receipts)
- [ ] @Mentions (autocomplete, notification triggers)
- [ ] Activity Feed (audit-backed chronological stream)
- [ ] AI Project Plan (draft breakdown from goal/scope)
- [ ] AI Risk Prediction (slippage & bottleneck flags)
- [ ] AI Meeting Summary (action items & owner extraction)
- [ ] Workflow Automation (trigger -> condition -> action rules)

## Phase 5 — Production Quality
- [ ] 2FA (TOTP setup, recovery codes, step-up checks)
- [ ] Granular RBAC (resource-level permissions, custom role policies)
- [ ] Audit Log Verification (tamper-evident logging, export, retention)
- [ ] Automated Backup & Restore (scheduled Neon/Postgres snapshots + restore drill)
- [ ] Complete E2E Tests (auth, RBAC, CRUD, workspace isolation flows)
- [ ] CI Security Gate (secret scan, dependency audit, PR test checks)
- [ ] Performance Monitoring (latency, error rate, slow query tracking)
- [ ] Accessibility (keyboard nav, ARIA, contrast checks)
- [ ] SEO & Documentation (API docs, setup guide, architecture notes)
- [ ] Production Demo (seeded sandbox, walkthrough script, final verification)
