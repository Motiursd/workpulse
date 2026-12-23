# WorkPulse Database Schema (PostgreSQL)

WorkPulse uses PostgreSQL as its primary relational database. The canonical schema definition lives in server/db/schema.sql (60 tables total).

Note: Legacy MySQL constructs (AUTO_INCREMENT, ENUM, INT) have been replaced with PostgreSQL equivalents (SERIAL / BIGSERIAL / UUID, TEXT or VARCHAR with CHECK constraints, and TIMESTAMPTZ).

## Connection Configuration
The backend connects using DATABASE_URL in .env:
DATABASE_URL=postgresql://user:password@localhost:5432/workpulse

## Table Overview (60 Tables)

### 1. Core Identity, Auth & Workspaces
- users
- workspaces
- workspace_members
- roles_permissions
- custom_roles
- custom_role_assignments
- password_reset_tokens
- email_verification_tokens
- otp_challenges
- audit_logs

### 2. Projects, Tasks, Sprints & Backlog
- projects
- project_milestones
- project_templates
- tasks
- task_dependencies
- task_comments
- task_attachments
- recurring_task_rules
- sprints
- sprint_tasks
- backlog_items

### 3. Messaging, Collaboration & Notifications
- chat_channels
- chat_members
- chat_messages
- direct_threads
- direct_messages
- group_conversations
- group_conversation_members
- group_messages
- notifications
- mention_notifications
- activity_logs
- activity_events
- collaborative_documents
- document_revisions
- document_presence
- shared_files
- scheduled_meetings
- meeting_attendees

### 4. Workload, Capacity & Performance
- workload_allocations
- team_capacity_plans
- capacity_plan_members
- member_skills
- task_skill_assignments
- employee_availability
- team_performance_snapshots

### 5. AI Assistance
- ai_project_plans
- ai_task_assignments
- ai_deadline_risks
- ai_project_summaries
- ai_meeting_notes
- ai_workload_analyses
- ai_productivity_recommendations
- ai_reports

### 6. Workflow Automation
- workflow_rules
- workflow_assignment_rules
- workflow_status_transitions
- workflow_deadline_reminders
- workflow_approvals
- workflow_trigger_runs

## Source of Truth
Verify column definitions, foreign keys, CHECK constraints, and indexes directly against:
- server/db/schema.sql
- server/db/seedPermissions.js
