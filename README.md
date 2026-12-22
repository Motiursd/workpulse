# WorkPulse

WorkPulse is a responsive team collaboration and project management web application built with a React frontend, a modular Node.js/Express backend (`server/index.js` / `server/app.js`), and a relational PostgreSQL database. It enables teams to manage projects, organize tasks, track deadlines, monitor progress, and use optional AI assistance with rate limiting and request logging.

## Live Deployment

- **Application & Frontend URL:** https://workpulse-production-f9de1d0e.up.railway.app
- **Login Page:** https://workpulse-production-f9de1d0e.up.railway.app/login
- **Health Check Endpoint:** https://workpulse-production-f9de1d0e.up.railway.app/health (`{"status":"ok"}`)
- **Hosting Infrastructure:** Railway (`workpulse` Node.js service + `PostgreSQL` database service, running on port `5000`)

## Tech Stack

- **Frontend:** HTML5, CSS3, JavaScript, React (responsive UI views, authentication, context providers & workspace flows)
- **Backend:** Node.js, Express (`server/` modular structure with `routes`, `controllers`, `middleware`, and `services`)
- **Database:** PostgreSQL (schema documented in `docs/DATABASE_SCHEMA.md`)
- **Testing:** Automated backend & UI test suites (`server/ai.test.js`, `server/health.test.js`, `server/management.test.js`, `server/us04.test.js`, and `tests/`)

## Key Features

- **Workspace & Project Management:** Create and track projects, tasks, filters, team views, and schedules.
- **Authentication & Access Control:** Protected routes, session/auth context, and role-based access control (`rbac.js`).
- **AI Assistance (`[US-06]`):** Structured prompt workflows, rate limiting (`aiRateLimit.js`), and fallback-safe responses.
- **Health & Observability:** Dedicated `/health` endpoint and structured request/error handling.

## Project Structure

```text
workpulse/
├── .github/                  # CI/CD workflows & repository automation
├── docs/                     # Database schema, SRS, UML/ER diagrams & API docs
├── server/                   # Backend (Node.js + Express + PostgreSQL)
│   ├── controllers/          # Request handlers (AI, projects, tasks, team)
│   ├── db/                   # Schema helpers & database utilities
│   ├── middleware/           # Rate limiting, HTTP helpers & RBAC
│   ├── routes/               # Express route definitions
│   ├── services/             # Business logic & AI service layer
│   ├── app.js                # Express application setup
│   ├── config.js             # Environment & runtime configuration
│   ├── db.js                 # Database connection/pool module
│   ├── index.js              # Server entry point
│   └── *.test.js             # Backend unit & integration tests
├── src/                      # Frontend (React application)
│   ├── assets/               # Static media & visual assets
│   ├── components/           # Reusable UI components & modals
│   ├── context/              # Global state & theme/toast providers
│   ├── hooks/                # Custom React hooks
│   ├── layouts/              # Dashboard & page layout wrappers
│   ├── pages/                # Route-level views (Dashboard, Projects, Tasks, Team, etc.)
│   ├── services/             # API clients & service wrappers
│   ├── styles/               # Global & component stylesheets
│   ├── utils/                # Permissions, validators & filter helpers
│   ├── App.jsx               # Root component & routing
│   └── main.jsx              # Frontend entry point
├── tests/                    # Frontend & end-to-end test suites
├── .env.example              # Environment variable template
├── .gitignore                # Ignored files & build artifacts
├── jest.config.cjs           # Jest test runner configuration
├── package.json              # Dependencies & npm scripts
├── LICENSE                   # Project license
├── SECURITY.md               # Security policy & reporting guidelines
└── README.md                 # Project documentation & setup overview
```

## Local Setup & Verification

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment variables:**
   Copy `.env.example` to `.env` and set your PostgreSQL, auth, and AI API values.
3. **Run tests:**
   ```bash
   npm test
   ```
4. **Start the application:**
   ```bash
   npm start
   ```
