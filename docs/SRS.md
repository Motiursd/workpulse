# Software Requirements Specification (SRS)
## Project: WorkPulse — Team Collaboration & Project Management System

**Version:** 1.0  
**Repository:** `abrar1424/workpulse` (forked from `Motiursd/workpulse`)  
**Live Deployment:** https://workpulse-production-f9de1d0e.up.railway.app  

---

## 1. Introduction

### 1.1 Purpose
The purpose of this Software Requirements Specification (SRS) document is to define the functional, non-functional, interface, and database requirements for **WorkPulse**, a web-based project and task management platform designed for software and organizational teams.

### 1.2 Scope
WorkPulse enables teams to register and authenticate users, create and track projects, assign and prioritize tasks with story points and due dates, manage team member allocations, and leverage optional AI-assisted task/project insights.

### 1.3 Definitions & Acronyms
- **SRS:** Software Requirements Specification
- **API:** Application Programming Interface
- **JWT:** JSON Web Token
- **RBAC:** Role-Based Access Control
- **CRUD:** Create, Read, Update, Delete
- **ERD:** Entity-Relationship Diagram

---

## 2. Overall Description

### 2.1 Product Perspective
WorkPulse follows a three-tier client-server architecture:
1. **Frontend Client:** Responsive React web application (`src/`) communicating over RESTful HTTP/JSON APIs.
2. **Backend Server:** Node.js & Express REST API (`server/`) handling authentication, business logic, validation, rate limiting, and AI integration.
3. **Database Layer:** PostgreSQL stores user accounts in the users table. The schema also defines projects, tasks, and team_members tables. In US-08 demo mode, project, task, and team records are persisted in the demo_workspace JSONB record with revision-based concurrency control.

### 2.2 User Classes and Characteristics
- **Admin / Project Manager:** Creates and manages projects, assigns tasks, sets priorities and story points, and manages team member allocations.
- **Team Member / User:** Registers an account, logs in, views assigned projects and tasks, updates task statuses (`todo`, `in_progress`, `done`), and monitors deadlines.

### 2.3 Operating Environment
- **Deployment Infrastructure:** Railway hosts the existing production environment with a MySQL service. The US-08 staging environment targets PostgreSQL-backed persistence, an Express backend, and a React frontend served from the production build.
- **Supported Browsers:** Modern desktop and mobile browsers (Chrome, Edge, Firefox, Safari)

---

## 3. Functional Requirements

### 3.1 Authentication & User Management (`[US-02]`)
- **FR-01 (User Registration):** Users shall be able to register with full name, email, and password with client-side and server-side input validation.
- **FR-02 (User Login):** Registered users shall log in using credentials and receive a signed JWT (`JWT_SECRET`, `JWT_EXPIRES_IN`) to access protected views.
- **FR-03 (Responsive Views):** All authentication (`/login`, `/register`) and workspace views shall adapt cleanly across desktop and mobile viewports.

### 3.2 Project Management
- **FR-04 (Create & Manage Projects):** Authenticated users can create, view, update, and delete projects with title, description, status, and timeline metadata.
- **FR-05 (Project Progress Tracking):** The system shall associate tasks with parent projects and reflect task completion states.

### 3.3 Task Management
- **FR-06 (Task CRUD):** Users can create, edit, filter, and delete tasks linked to projects.
- **FR-07 (Task Attributes):** Each task shall support status (`todo`, etc.), priority (`low`, `medium`, `high`), `story_points`, and `due_date`[cite: 8].

### 3.4 Team & Member Management
- **FR-08 (Team Directory & Allocation):** The system shall maintain `team_members` records (`full_name`, `designation`, `department`, `allocated_tasks`) optionally linked to registered `users.id`[cite: 8].

### 3.5 AI Assistance & System Health
- **FR-09 (Optional AI Integration):** When `AI_ENABLED=true`, the backend shall expose AI endpoints configured via `AI_API_URL`, `AI_API_KEY`, and `AI_MODEL`.
- **FR-10 (Health Check):** The server shall expose `GET /health` returning `{"status":"ok"}` for uptime monitoring.

---

## 4. Non-Functional Requirements

- **NFR-01 (Security):** Passwords shall be securely hashed before database storage; protected endpoints shall validate JWT bearer tokens and enforce CORS (`CLIENT_URL`) and rate limiting.
- **NFR-02 (Performance & Availability):** API responses for standard CRUD operations shall execute within 500ms under normal load; Railway health checks ensure continuous availability.
- **NFR-03 (Usability & Responsiveness):** Forms shall provide clear inline validation errors and responsive layouts without horizontal overflow.
- **NFR-04 (Maintainability):** Backend code shall follow modular separation (`routes/`, `controllers/`, `middleware/`, `services/`) with automated Jest/Supertest test coverage (`server/*.test.js`).

---

## 5. Data Requirements (Summary)
The relational schema (detailed in `docs/DATABASE_SCHEMA.md`) consists of four core entities:
1. `users` — Registered platform users and authentication credentials.
2. `projects` — Organizational projects tracked in WorkPulse.
3. `tasks` — Work items belonging to projects with `priority`, `story_points`, `due_date`, and `created_at`[cite: 8].
4. `team_members` — Team roster linked to `users.id` tracking `designation`, `department`, and `allocated_tasks`[cite: 8].