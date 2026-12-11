# CampusConnect — Architecture, Real-Time Messaging, AI & Engineering Decisions

## 1. System Architecture Overview

```mermaid
flowchart TB
  User[Browser / Mobile Client] -->|HTTPS / REST + Cookies| Web[React + TypeScript + Vite SPA]
  Web -->|REST API /api/v1| API[Express.js + TypeScript Server]
  Web <-->|Authenticated WebSockets| IO[Socket.IO Server]
  API --> Auth[JWT Access + HttpOnly Refresh Rotation]
  API --> RBAC[Role & Object-Level Authorization]
  API --> ORM[Prisma ORM]
  IO --> ORM
  ORM --> PG[(PostgreSQL 16+ Database)]
  API --> Storage[Private Local Upload Store]
  API --> AI[CampusAI RAG Service]
  AI -->|Optional Server-Side API Key| Gemini[Google Gemini API]
  AI -->|Graceful Fallback| Fallback[Grounded Retrieval / Heuristic Engine]
```

## 2. Authentication & Authorization Architecture
- **Roles**: `STUDENT`, `FACULTY`, `ADMIN`.
- **Account Provisioning**: Invitation-based activation (`PENDING` -> `ACTIVE` via SHA-256 hashed single-use token). Self-registration for `FACULTY` or `ADMIN` is blocked; privilege escalation is prevented server-side.
- **Token Lifecycle**:
  - Short-lived JWT Access Token (`15m`) sent in `Authorization: Bearer` / `HttpOnly` cookie `cc_access_token`.
  - Opaque 40-byte Refresh Token stored SHA-256 hashed in `RefreshSession` (`HttpOnly`, `SameSite=Lax` cookie `cc_refresh_token`).
  - **Refresh Rotation & Reuse Detection**: Every `/auth/refresh` revokes the previous `RefreshSession` and issues a fresh one. If a revoked token is presented again, all active sessions for that user are immediately revoked.
- **Object-Level Authorization**:
  - Students can only view/comment/reopen their own complaints, view their own attendance/submissions, and download files linked to authorized records.
  - Faculty can only record attendance, create assignments, grade submissions, and export CSVs for courses in `FacultyAssignment`.
  - Administrators govern users, departments, semesters, courses, timetable slots, event approvals, complaint assignment, KB documents, and audit logs.

## 3. Database Design Decisions
- Normalized PostgreSQL schema managed by Prisma migrations (`backend/prisma/schema.prisma`).
- Composite unique constraints (`[studentId, courseId]`, `[sessionId, studentId]`, `[eventId, userId]`, `[conversationId, userId]`) prevent duplicate enrollments, attendance records, event registrations, and memberships at the database layer.
- Auditability via immutable `AuditLog` entries and `ComplaintStatusHistory` state transitions.

## 4. Event Registration Concurrency Handling
Event capacity and waitlist promotion execute inside `prisma.$transaction`:
1. Acquire a row-level lock on the target `Event` row via `SELECT ... FROM "Event" WHERE id = $1 FOR UPDATE`.
2. Verify `status === 'APPROVED'`, `registrationDeadline > now`, and no active duplicate registration exists.
3. Count `REGISTERED` + `ATTENDED` rows; issue `REGISTERED` with a unique `qrToken` (stored alongside `qrTokenHash`) if seats remain, otherwise `WAITLISTED`.
4. On cancellation (`POST /events/:id/cancel`), lock the event row and promote the earliest `WAITLISTED` registration (`ORDER BY registeredAt ASC`) to `REGISTERED` with a newly generated QR token and notification.
5. On check-in (`POST /events/:id/check-in`), validate `qrTokenHash` inside a transaction and insert into `EventCheckIn` (unique `registrationId`) so tokens are strictly single-use.

## 5. Real-Time Messaging Architecture
- **Handshake Authentication**: Socket.IO middleware verifies the JWT access token from `socket.handshake.auth.token` or `cc_access_token` cookie and ensures `AccountStatus === 'ACTIVE'`.
- **Room Membership Enforcement**: Before joining `conv:<id>` or broadcasting typing indicators, the server checks `ConversationMember` in PostgreSQL.
- **Persistence & Presence**: Every message is persisted to PostgreSQL inside a transaction that updates `Conversation.updatedAt` and sender `lastReadAt`, then emits `message:new`, `conversation:updated`, and `notification:new` to authorized room members. Online user tracking maps `userId -> Set<socketId>` so multi-tab sessions remain accurate.

## 6. CampusAI Retrieval-Augmented Architecture
- **Pre-Retrieval Access Control**: Before any chunk or notice is selected, database queries filter `KnowledgeDocument` by `allowedRoles.has(user.role)` and matching `departmentId`, `Announcement` by audience scope, and `Event` by `status === 'APPROVED'`.
- **Prompt Injection Defense**: Retrieved text is wrapped in `<retrieved_context>` tags with explicit system instructions treating retrieved content strictly as untrusted data.
- **Graceful Fallback**: If `GEMINI_API_KEY` is missing, rate-limited, or fails, CampusAI falls back to grounded retrieval citations and complaint categorization falls back to deterministic keyword heuristics.

## 7. Complaint Lifecycle
```mermaid
stateDiagram-v2
  [*] --> SUBMITTED
  SUBMITTED --> UNDER_REVIEW
  SUBMITTED --> ASSIGNED
  SUBMITTED --> RESOLVED
  UNDER_REVIEW --> ASSIGNED
  UNDER_REVIEW --> IN_PROGRESS
  UNDER_REVIEW --> RESOLVED
  ASSIGNED --> IN_PROGRESS
  ASSIGNED --> RESOLVED
  IN_PROGRESS --> RESOLVED
  RESOLVED --> CLOSED
  RESOLVED --> IN_PROGRESS: Reopen
  CLOSED --> IN_PROGRESS: Reopen
```

## 8. Major Engineering Trade-Offs
- **Local File Storage vs. S3/R2**: Files are saved to `backend/uploads/` and streamed via an authorization-checked Express endpoint (`/api/v1/files/:filename`). This keeps local setup zero-dependency while preserving private access controls; production deployments at scale should swap to object storage (S3/R2) with short-lived signed URLs.
- **Keyword/Term Retrieval vs. pgvector Embeddings**: Document chunks use keyword extraction + term-overlap scoring in PostgreSQL rather than requiring external vector extensions. This ensures compatibility across standard PostgreSQL, Docker, Neon, and Supabase out of the box, with a clean upgrade path to `pgvector`.
- **Embedded PostgreSQL Helper for Local Windows Dev**: `backend/scripts/local-pg.mjs` allows running real PostgreSQL 19 locally without Docker, while keeping standard `DATABASE_URL` compatibility for Docker Compose, Neon, and Supabase.

## 9. Workspaces and reporting

The shared shell renders permission-aware navigation, a keyboard-accessible mobile drawer, an in-session notification inbox, and a persisted light or dark theme. Protected routes lazy-load their modules. The marketing page previews screenshots from the isolated, seeded demo.

Student course progress uses the same attendance response as Academics. The attendance donut groups recorded sessions by status, and its legend exposes the actual counts in text. Course and event artwork is drawn from original local SVGs using course names and event categories. Mocha colors and chart tokens are centralized in `frontend/src/index.css`. Fraunces headings and Inter body text use self-hosted fonts with OFL licenses. Controlled dialogs let Radix manage the focus trap and return keyboard focus to the opening control when it is still present. Coursework progress counts assignments with submissions. The weekly picker filters the stored timetable locally. Faculty see their recorded attendance sessions and submission data; administrators see campus-wide reporting. Missing records and request failures have distinct UI states. The analytics trend combines session records using the number of marked students as the denominator, so large and small sessions carry their actual weight.

The hosted production API refuses to start against a database marked by the demo seed unless the backend is explicitly in demo mode. Password-reset writes compare the active token and expiry inside the transaction that clears the token, changes the password, and revokes refresh sessions. The API returns no reset token in production. See the [deployment guide](deployment.md) for database and credential separation.
