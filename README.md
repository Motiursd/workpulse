# WorkPulse — Team & Task Management Web Application

WorkPulse is a collaborative project, task, and team management web application built with React, Vite, and a modular REST API architecture, organized with Git-flow branching and ClickUp sprint tracking.

## Key Features
- **Dashboard Overview:** Quick workspace summary and project status tracking.
- **Projects Management:** Create, view, update, and manage projects.
- **Task Management:** Organize tasks with status, priority, assignee, and sprint tracking.
- **Team Directory:** Track team members and workload distribution.
- **AI Productivity Assistant:** Prompt templates, subtask suggestions, and fallback support when offline.
- **API Service Layer:** Centralized client (`src/services/api.js`) ready for backend & JWT integration.

## Project Structure
```text
workpulse/
├── docs/
│   ├── API_CONTRACT.md
│   └── DATABASE_SCHEMA.md
├── src/
│   ├── components/
│   │   ├── AIAssistantModal.jsx
│   │   ├── DashboardLayout.jsx
│   │   ├── Navbar.jsx
│   │   ├── ProjectCard.jsx
│   │   └── Sidebar.jsx
│   ├── context/
│   ├── hooks/
│   ├── layouts/
│   ├── pages/
│   ├── services/
│   │   └── api.js
│   ├── styles/
│   └── utils/
├── .env.example
├── vercel.json
└── package.json