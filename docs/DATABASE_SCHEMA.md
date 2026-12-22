# WorkPulse Database Schema Blueprint (PostgreSQL)

## 1. `users`
- `id` (INT, PK, AUTO_INCREMENT)
- `name` (VARCHAR(120), NOT NULL)
- `email` (VARCHAR(150), UNIQUE, NOT NULL)
- `password_hash` (VARCHAR(255), NOT NULL)
- `role` (ENUM('admin', 'member'), DEFAULT 'member')
- `created_at` (TIMESTAMP, DEFAULT CURRENT_TIMESTAMP)

## 2. `projects`
- `id` (INT, PK, AUTO_INCREMENT)
- `title` (VARCHAR(150), NOT NULL)
- `description` (TEXT)
- `status` (ENUM('planning', 'in_progress', 'completed', 'on_hold'), DEFAULT 'planning')
- `owner_id` (INT, FK -> `users.id`)
- `due_date` (DATE, NULL)
- `created_at` (TIMESTAMP, DEFAULT CURRENT_TIMESTAMP)

## 3. `tasks`
- `id` (INT, PK, AUTO_INCREMENT)
- `project_id` (INT, FK -> `projects.id`, ON DELETE CASCADE)
- `assignee_id` (INT, FK -> `users.id`, NULL)
- `title` (VARCHAR(180), NOT NULL)
- `description` (TEXT)
- `status` (ENUM('todo', 'in_progress', 'in_review', 'done'), DEFAULT 'todo')
- `priority` (ENUM('low', 'medium', 'high'), DEFAULT 'medium')
- `story_points` (INT, DEFAULT 1)
- `due_date` (DATE, NULL)
- `created_at` (TIMESTAMP, DEFAULT CURRENT_TIMESTAMP)

## 4. `team_members`
- `id` (INT, PK, AUTO_INCREMENT)
- `user_id` (INT, FK -> `users.id`, NULL)
- `full_name` (VARCHAR(120), NOT NULL)
- `designation` (VARCHAR(120))
- `department` (VARCHAR(100))
- `allocated_tasks` (INT, DEFAULT 0)
- `created_at` (TIMESTAMP, DEFAULT CURRENT_TIMESTAMP)