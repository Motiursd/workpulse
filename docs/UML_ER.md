# WorkPulse UML and ER Diagrams

## 1. System Architecture

```mermaid
flowchart TD
    U[User]
    F[React Frontend]
    B[Express REST API]
    A[Authentication]
    W[Workspace Management]
    D[(PostgreSQL)]
    E[Email Service]
    AI[Optional AI Service]

    U --> F
    F -->|HTTPS JSON| B
    B --> A
    B --> W
    A --> D
    W --> D
    A --> E
    B --> AI
```

## 2. User Interaction Diagram

```mermaid
flowchart LR
    M[Team Member]
    A[Administrator]

    subgraph WorkPulse
        R([Register])
        L([Login])
        P([Manage Projects])
        T([Manage Tasks])
        V([View Team])
        S([Search and Filter])
        D([Delete Resources])
        O([Logout])
    end

    M --> R
    M --> L
    M --> P
    M --> T
    M --> V
    M --> S
    M --> O

    A --> L
    A --> P
    A --> T
    A --> V
    A --> D
    A --> O
```

## 3. UML Sequence Diagram — Authentication

```mermaid
sequenceDiagram
    actor User
    participant UI as React
    participant API as Express
    participant DB as PostgreSQL
    participant Mail as Email Service

    User->>UI: Submit email and password
    UI->>API: Request sign-in code
    API->>DB: Retrieve account
    DB-->>API: Account information
    API->>Mail: Send verification code
    Mail-->>User: Deliver email
    User->>UI: Enter verification code
    UI->>API: Verify code

    alt Valid code
        API-->>UI: Verification confirmed
        UI->>API: Login
        API->>DB: Update session
        API-->>UI: User and tokens
        UI-->>User: Display dashboard
    else Invalid code
        API-->>UI: Validation error
        UI-->>User: Display error
    end
```

## 4. UML Sequence Diagram — Task Creation

```mermaid
sequenceDiagram
    actor User
    participant UI as React
    participant API as Express
    participant DB as PostgreSQL

    User->>UI: Submit task form
    UI->>API: POST /api/tasks
    API->>API: Authenticate and validate
    API->>DB: Load workspace
    DB-->>API: Workspace and revision

    alt Valid task and project
        API->>DB: Save updated workspace
        DB-->>API: Save result
        API-->>UI: HTTP 201
        UI-->>User: Display new task
    else Invalid request
        API-->>UI: HTTP 400 or 404
        UI-->>User: Display error
    end
```

## 5. Entity Relationship Diagram

```mermaid
erDiagram
    USERS ||--o{ PROJECTS : owns
    USERS ||--o{ TASKS : receives
    USERS ||--o{ TEAM_MEMBERS : represents
    PROJECTS ||--o{ TASKS : contains

    USERS {
        text id PK
        text name
        text email UK
        text password_hash
        text role
        text avatar
        text provider
        boolean email_verified
        text refresh_token
        timestamptz last_login_at
        timestamptz created_at
        timestamptz updated_at
    }

    PROJECTS {
        int id PK
        text owner_id FK
        varchar name
        text description
        varchar status
        timestamptz created_at
    }

    TASKS {
        int id PK
        int project_id FK
        text assignee_id FK
        varchar title
        text description
        varchar status
        varchar priority
        int story_points
        date due_date
        timestamptz created_at
    }

    TEAM_MEMBERS {
        int id PK
        text user_id FK
        varchar full_name
        varchar designation
        varchar department
        int allocated_tasks
        timestamptz created_at
    }

    DEMO_WORKSPACE {
        smallint id PK
        bigint revision
        jsonb payload
    }
```

## 6. UML Class Diagram

```mermaid
classDiagram
    class User {
        +String id
        +String name
        +String email
        +String role
        +login()
        +logout()
    }

    class Project {
        +String id
        +String name
        +String status
        +Number progress
        +create()
        +update()
        +delete()
    }

    class Task {
        +String id
        +String title
        +String priority
        +String status
        +create()
        +updateStatus()
    }

    class TeamMember {
        +String id
        +String name
        +String email
        +String department
        +String status
    }

    User "1" --> "0..*" Project : manages
    Project "1" --> "0..*" Task : contains
    TeamMember "0..1" --> "0..*" Task : assigned
```

## 7. Implementation Notes

The ER diagram describes the PostgreSQL schema.

Project owners, task assignees and linked team user records
are optional in the relational schema.

The class diagram describes the logical application model.

The hosted academic demo currently persists workspace
objects in the demo_workspace JSONB record.