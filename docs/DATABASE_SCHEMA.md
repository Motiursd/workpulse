# WorkPulse Database Schema Documentation

## 1. Introduction

WorkPulse uses PostgreSQL to support user authentication,
project management, task management, team management and
persistent workspace storage.

This document describes the database structure, table
definitions, data types, constraints, relationships,
indexing strategy and data persistence implementation
for the US-08 release.

## 2. Database Technology

| Component | Technology |
|---|---|
| Database Management System | PostgreSQL |
| Backend Runtime | Node.js |
| Backend Framework | Express.js |
| Database Driver | node-postgres (pg) |
| Connection Management | PostgreSQL Connection Pool |
| Query Method | Parameterized SQL Queries |
| Workspace Storage | JSONB |
| Deployment Platform | Railway |
| Configuration | Environment Variables |

## 3. Database Architecture

The database consists of five tables.

| Table | Purpose |
|---|---|
| users | Authentication and user account information |
| projects | Relational project data |
| tasks | Relational task information |
| team_members | Relational team member information |
| demo_workspace | Persistent shared workspace data |

The authentication system stores account information in
the users table.

The US-08 live workspace implementation stores project,
task and team data in the demo_workspace table using JSONB.

The relational projects, tasks and team_members tables
provide the normalized database structure for future
direct SQL-based CRUD integration.

## 4. Database Connection

The database connection is managed through:

`server/db.js`

The application uses the PostgreSQL connection pool
provided by the pg package.

### Required Environment Variable

```env
DATABASE_URL=postgresql://username:password@hostname:5432/database_name
```

The connection string must be supplied through environment
configuration.

Actual database credentials must never be committed to
the GitHub repository.

## 5. Table Definitions

### 5.1 Users Table

**Table Name:** `users`

**Purpose:** Stores user accounts, authentication information,
roles and email verification status.

| Column | Data Type | Constraints / Default |
|---|---|---|
| id | TEXT | PRIMARY KEY |
| name | TEXT | NOT NULL |
| email | TEXT | UNIQUE, NOT NULL |
| password_hash | TEXT | NULL allowed |
| role | TEXT | NOT NULL, DEFAULT 'member' |
| avatar | TEXT | DEFAULT '' |
| provider | TEXT | NOT NULL, DEFAULT 'email' |
| email_verified | BOOLEAN | NOT NULL, DEFAULT FALSE |
| refresh_token | TEXT | NULL allowed |
| last_login_at | TIMESTAMPTZ | NULL allowed |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT NOW() |
| updated_at | TIMESTAMPTZ | NOT NULL, DEFAULT NOW() |

#### Responsibilities

- User registration and authentication
- Email verification status management
- User role management
- Refresh token management
- Login activity tracking

### 5.2 Projects Table

**Table Name:** `projects`

**Purpose:** Defines the relational structure for project
information and project ownership.

| Column | Data Type | Constraints / Default |
|---|---|---|
| id | SERIAL | PRIMARY KEY |
| owner_id | TEXT | FOREIGN KEY, NULL allowed |
| name | VARCHAR(160) | NOT NULL |
| description | TEXT | NULL allowed |
| status | VARCHAR(40) | NOT NULL, DEFAULT 'active' |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT NOW() |

#### Foreign Key

- `owner_id` references `users(id)`.
- The foreign key uses `ON DELETE SET NULL`.

Deleting a user preserves the associated project records
and removes their ownership references.

### 5.3 Tasks Table

**Table Name:** `tasks`

**Purpose:** Defines the relational structure for project
tasks, assignments, priorities and deadlines.

| Column | Data Type | Constraints / Default |
|---|---|---|
| id | SERIAL | PRIMARY KEY |
| project_id | INT | FOREIGN KEY, NOT NULL |
| assignee_id | TEXT | FOREIGN KEY, NULL allowed |
| title | VARCHAR(180) | NOT NULL |
| description | TEXT | NULL allowed |
| status | VARCHAR(30) | NOT NULL, DEFAULT 'todo' |
| priority | VARCHAR(20) | NOT NULL, DEFAULT 'medium' |
| story_points | INT | NOT NULL, DEFAULT 1 |
| due_date | DATE | NULL allowed |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT NOW() |

#### Allowed Task Status Values

- todo
- in_progress
- in_review
- done

#### Allowed Task Priority Values

- low
- medium
- high

#### Foreign Keys

- `project_id` references `projects(id)`.
- `assignee_id` references `users(id)`.

#### Referential Actions

- Project deletion uses `ON DELETE CASCADE`.
- Assignee deletion uses `ON DELETE SET NULL`.

The database enforces valid task status and priority
values through CHECK constraints.

### 5.4 Team Members Table

**Table Name:** `team_members`

**Purpose:** Defines the relational structure for team
member profiles and task allocation information.

| Column | Data Type | Constraints / Default |
|---|---|---|
| id | SERIAL | PRIMARY KEY |
| user_id | TEXT | FOREIGN KEY, NULL allowed |
| full_name | VARCHAR(120) | NOT NULL |
| designation | VARCHAR(120) | NULL allowed |
| department | VARCHAR(100) | NULL allowed |
| allocated_tasks | INT | NOT NULL, DEFAULT 0 |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT NOW() |

#### Foreign Key

- `user_id` references `users(id)`.
- The foreign key uses `ON DELETE SET NULL`.

Team member records can remain available after the
associated user account is deleted.

### 5.5 Demo Workspace Table

**Table Name:** `demo_workspace`

**Purpose:** Provides persistent storage for the US-08
shared workspace implementation.

| Column | Data Type | Constraints / Default |
|---|---|---|
| id | SMALLINT | PRIMARY KEY, CHECK (id = 1) |
| revision | BIGINT | NOT NULL, DEFAULT 0 |
| payload | JSONB | NOT NULL, DEFAULT '{}' |

The table contains a single shared workspace record.

The payload stores three collections.

- Projects
- Tasks
- Team members

#### Example JSONB Structure

```json
{
  "projects": [
    [
      "project-001",
      {
        "id": "project-001",
        "name": "WorkPulse Development",
        "status": "In Progress",
        "progress": 60
      }
    ]
  ],
  "tasks": [
    [
      "task-001",
      {
        "id": "task-001",
        "title": "Implement REST API",
        "projectId": "project-001",
        "status": "Todo",
        "priority": "Medium"
      }
    ]
  ],
  "team": [
    [
      "member-001",
      {
        "id": "member-001",
        "name": "Example Developer",
        "role": "Developer",
        "department": "Engineering"
      }
    ]
  ]
}
```

The example uses simplified identifiers for readability.
The application generates UUIDs for new workspace records.

Each collection is stored as an array of key-value pairs
so that the application can reconstruct JavaScript Maps.

## 6. Entity Relationship Diagram

The following diagram represents the normalized relational
database structure.

```mermaid
erDiagram
    USERS o|--o{ PROJECTS : owns
    USERS o|--o{ TASKS : assigned
    USERS o|--o{ TEAM_MEMBERS : links
    PROJECTS ||--o{ TASKS : contains

    USERS {
        TEXT id PK
        TEXT name
        TEXT email UK
        TEXT password_hash
        TEXT role
        TEXT avatar
        TEXT provider
        BOOLEAN email_verified
        TEXT refresh_token
        TIMESTAMPTZ last_login_at
        TIMESTAMPTZ created_at
        TIMESTAMPTZ updated_at
    }

    PROJECTS {
        SERIAL id PK
        TEXT owner_id FK
        VARCHAR name
        TEXT description
        VARCHAR status
        TIMESTAMPTZ created_at
    }

    TASKS {
        SERIAL id PK
        INT project_id FK
        TEXT assignee_id FK
        VARCHAR title
        TEXT description
        VARCHAR status
        VARCHAR priority
        INT story_points
        DATE due_date
        TIMESTAMPTZ created_at
    }

    TEAM_MEMBERS {
        SERIAL id PK
        TEXT user_id FK
        VARCHAR full_name
        VARCHAR designation
        VARCHAR department
        INT allocated_tasks
        TIMESTAMPTZ created_at
    }

    DEMO_WORKSPACE {
        SMALLINT id PK
        BIGINT revision
        JSONB payload
    }
```

The demo_workspace table operates independently and
contains no foreign key relationships.

## 7. Database Relationships

| Parent Table | Child Table | Relationship |
|---|---|---|
| users | projects | One-to-Many |
| users | tasks | One-to-Many |
| users | team_members | One-to-Many |
| projects | tasks | One-to-Many |

### Relationship Rules

1. A user may own multiple projects.
2. A user may be assigned multiple tasks.
3. A project may contain multiple tasks.
4. Each relational task belongs to one project.
5. A team member may reference a registered user.
6. User references in projects, tasks and team members
   may be null.

## 8. Database Indexing Strategy

The database schema includes indexes to support common
lookup and filtering operations.

| Index Name | Table | Indexed Columns |
|---|---|---|
| idx_users_email_lower | users | LOWER(email) |
| idx_tasks_project_id | tasks | project_id |
| idx_tasks_assignee_id | tasks | assignee_id |
| idx_tasks_status_priority | tasks | status, priority |
| idx_team_members_user_id | team_members | user_id |

Primary key and unique constraints also create supporting
indexes in PostgreSQL.

The lower-case email index supports case-insensitive
email lookup during authentication.

## 9. Data Integrity

The relational schema uses the following constraints.

| Constraint | Purpose |
|---|---|
| PRIMARY KEY | Uniquely identifies each record |
| FOREIGN KEY | Maintains relationships between tables |
| UNIQUE | Prevents duplicate stored email values |
| NOT NULL | Requires mandatory values |
| CHECK | Restricts allowed values |
| DEFAULT | Assigns initial values |
| ON DELETE CASCADE | Removes dependent records |
| ON DELETE SET NULL | Preserves records after reference removal |

Workspace JSONB records are validated separately through
the application controllers and validation middleware.

## 10. Database Normalization

The relational schema separates users, projects,
tasks and team members into individual tables.

This design supports normalization by:

- Separating independent entities
- Using primary keys to identify records
- Using foreign keys to maintain relationships
- Reducing duplicated user and project information

The demo_workspace table uses a denormalized JSONB
structure to support the existing workspace API.

## 11. Database Migration

The database initialization process is managed through:

`ops/migrate.mjs`

The primary SQL schema is located at:

`server/db/schema.sql`

### Migration Command

```bash
node ops/migrate.mjs
```

### Required Configuration

```env
WORKPULSE_DEMO=true
VITE_LIVE_WORKSPACE=true
VITE_USE_MOCK=false
VITE_API_BASE_URL=/api
```

A valid PostgreSQL DATABASE_URL is also required.

### Migration Process

1. Establish the PostgreSQL connection.
2. Begin a database transaction.
3. Apply the SQL schema.
4. Verify the required table columns.
5. Create the demo_workspace table.
6. Initialize the shared workspace record.
7. Commit the transaction.

If an SQL operation fails, the migration attempts to
roll back the transaction.

### Expected Successful Output

```text
SCHEMA_OK users projects tasks team_members demo_workspace
```

The migration is intended to support repeated initialization
without deleting existing workspace data.

It does not automatically convert existing MySQL databases
or import legacy records.

## 12. Persistent Workspace Operations

The US-08 implementation manages shared workspace data
through `ops/demo.mjs`.

### Read Operations

1. Retrieve the workspace payload and revision.
2. Convert stored collections into JavaScript Maps.
3. Attach the workspace to the incoming request.
4. Process the requested operation.

### Write Operations

1. Validate the request payload.
2. Apply the requested change.
3. Serialize the updated collections.
4. Update the JSONB payload.
5. Increment the workspace revision.
6. Return the operation result.

## 13. Concurrency Control

WorkPulse uses optimistic concurrency control through
the revision column of the demo_workspace table.

The update operation follows this SQL pattern.

```sql
UPDATE demo_workspace
SET payload = $1,
    revision = revision + 1
WHERE id = 1
  AND revision = $2;
```

If another request changes the workspace first,
the revision check prevents the stale update.

The API returns HTTP 409 when a workspace revision
conflict is detected.

The client should refresh its data before retrying.

## 14. Parameterized Queries

The backend uses parameterized SQL queries for dynamic
database values.

Example:

```sql
SELECT id, name, email, role
FROM users
WHERE LOWER(email) = $1;
```

Query parameters are supplied separately from the SQL
statement through the PostgreSQL driver.

## 15. Authentication and Data Protection

- Store password hashes instead of plaintext passwords.
- Keep database credentials in environment variables.
- Restrict workspace access to authenticated invited users
  when demo mode is enabled.
- Restrict workspace deletion operations to administrators.
- Maintain separate JWT access and refresh signing secrets.
- Keep sensitive authentication data outside public API responses.
- Use parameterized database queries.

Temporary OTP verification records are stored in server
memory and expire according to the authentication logic.

## 16. Database Health Monitoring

The following endpoints verify PostgreSQL connectivity.

```http
GET /health
GET /api/health
```

The application executes a lightweight database query.

```sql
SELECT 1;
```

Expected successful response:

```json
{
  "status": "ok",
  "database": "connected"
}
```

A database connection failure returns HTTP 500.

A successful health check confirms database connectivity.
Schema correctness and workspace persistence require
additional integration tests.

## 17. Current Implementation Limitations

- The live demo uses a single shared workspace.
- JSONB updates rewrite the workspace payload.
- Concurrent updates may require conflict resolution.
- OTP verification state is stored in application memory.
- The normalized CRUD tables are available for future
  direct SQL integration.
- Existing MySQL data requires a separate migration plan.

## 18. Future Improvements

- Implement direct relational CRUD operations.
- Introduce multi-workspace support.
- Add database-level workspace ownership.
- Implement automated backup and recovery procedures.
- Introduce versioned database migrations.
- Add persistent OTP storage with expiration.
- Evaluate query performance using production workloads.

## 19. Related Documentation

- [Project README](../README.md)
- [Software Requirements Specification](SRS.md)
- [API Documentation](API_CONTRACT.md)
- [Deployment Guide](DEPLOYMENT.md)
- [UML and ER Diagrams](UML_ER.md)

## 20. Implementation References

- [Database Connection](../server/db.js)
- [Database Schema](../server/db/schema.sql)
- [Database Migration](../ops/migrate.mjs)
- [Workspace Persistence](../ops/demo.mjs)
- [Authentication and API Server](../server/app.js)
- [Response Management](../server/management.js)