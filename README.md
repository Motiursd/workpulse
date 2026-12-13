# WorkPulse

WorkPulse is a responsive team collaboration and project management web application built with a modern frontend, a Node.js/Express backend (`server/index.js` / `server/app.js`), and a relational MySQL database. It helps teams manage projects, organize tasks, track deadlines, monitor progress, and use optional AI assistance with rate limiting and request logging.

## Live Deployment

- **Application & Frontend URL:** https://workpulse-production-f9de1d0e.up.railway.app
- **Login Page:** https://workpulse-production-f9de1d0e.up.railway.app/login
- **Health Check Endpoint:** https://workpulse-production-f9de1d0e.up.railway.app/health (`{"status":"ok"}`)
- **Hosting Infrastructure:** Railway (`workpulse` Node.js service + `MySQL` database service, running on port `5000`)

## Tech Stack

- **Frontend:** HTML5, CSS3, JavaScript, React (responsive UI views, authentication & workspace flows)
- **Backend:** Node.js, Express (`server/` modular structure with `routes`, `controllers`, `middleware`, and `services`)
- **Database:** MySQL (schema documented in `docs/DATABASE_SCHEMA.md`)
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