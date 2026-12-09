# WorkPulse

WorkPulse is a collaborative project and task management web application built with React, featuring role-based access control (RBAC), drag-and-drop Kanban workflows, real-time filtering and analytics, theme customization, and a modular service layer designed for clean backend integration.

## Key Features

- **Architecture & State Management:** Modular React Context providers (`AuthContext`, `AppContext`, `ToastContext`, `ThemeContext`) paired with a decoupled API service layer (`apiClient`, `authService`, `projectService`, `taskService`).
- **Role-Based Access Control (RBAC):** Centralized permission rules (`permissions.js`) and route guards (`ProtectedRoute`) to protect privileged actions and views.
- **Interactive Kanban Board:** Three-column task workflow (`To Do`, `In Progress`, `Done`) supporting HTML5 drag-and-drop status transitions and instant toast feedback.
- **Search, Filtering, Sorting & Analytics:** Real-time task search, status and priority filters, sorting helpers (`taskFilters.js`), and live KPI summary cards (`AnalyticsSummary`).
- **UX States & Resilience:** Skeleton loaders (`SkeletonLoader`), contextual empty states (`EmptyState`), form input validation (`validators.js`), confirmation dialogs (`ConfirmDialog`), and a top-level `ErrorBoundary`.
- **Light & Dark Theme + Responsive Layout:** Persistent theme switching (`localStorage` + `data-theme`) and responsive styling across desktop and mobile viewports.

## Project Structure (Overview)

```text
src/
├── components/     # KanbanBoard, AnalyticsSummary, TaskFilterBar, SkeletonLoader, EmptyState, ConfirmDialog, ErrorBoundary
├── context/        # AuthContext, AppContext, ToastContext, ThemeContext
├── pages/          # Application views and dashboard layouts
├── services/       # API client and domain services (auth, projects, tasks)
└── utils/          # RBAC permissions, task filtering/sorting, and form validators