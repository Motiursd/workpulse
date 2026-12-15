# WorkPulse

WorkPulse is a responsive team collaboration and project management web application built with React, Vite, Node.js, and Express. It helps teams manage projects, organize tasks, track deadlines, monitor progress, and use optional AI assistance. The US-08 implementation introduces PostgreSQL-backed persistence and deployment verification tools.

## Live Deployment

- **Application & Frontend URL:** https://workpulse-production-f9de1d0e.up.railway.app
- **Login Page:** https://workpulse-production-f9de1d0e.up.railway.app/login
- **Health Check Endpoint:** https://workpulse-production-f9de1d0e.up.railway.app/health (`{"status":"ok"}`)
- **Hosting Infrastructure:** Railway. The existing production environment includes a MySQL service. The US-08 staging deployment targets a Node.js/Express service and a separate PostgreSQL database.

## Tech Stack

- **Frontend:** HTML5, CSS3, JavaScript, React (responsive UI views, authentication & workspace flows)
- **Backend:** Node.js, Express (`server/` modular structure with `routes`, `controllers`, `middleware`, and `services`)
- **Database (US-08):** PostgreSQL with relational tables and JSONB-backed demo workspace persistence. See [Database Schema](docs/DATABASE_SCHEMA.md).
- **Testing:** Automated backend & UI test suites (`server/ai.test.js`, `server/health.test.js`, `server/management.test.js`, and `tests/`)

## Project Structure

```text
workpulse/
├── docs/                  # Database schema, SRS, UML/ER diagrams, API docs
├── server/                # Express app, routes, controllers, middleware, services & tests
├── src/                   # Frontend application source code
├── tests/                 # Test files
├── .env.example           # Environment variable template
└── README.md              # Project overview & setup guide