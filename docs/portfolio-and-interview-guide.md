# CampusConnect — Portfolio Summary, Resume Bullets & Interview Preparation Guide

## 1. Portfolio Summary
**CampusConnect — Intelligent Campus Management & Collaboration Platform** is a full-stack multi-role education SaaS application built with React, TypeScript, Tailwind CSS, Node.js, Express, PostgreSQL, Prisma ORM, Socket.IO, and server-side Gemini AI integration. It unifies academic tracking, role-scoped announcements, transactionally safe event ticketing with QR check-in, SLA-monitored grievance resolution, real-time messaging, and access-controlled retrieval-augmented AI assistance.

## 2. Accurate Resume Bullet Points
- Architected and built **CampusConnect**, a full-stack multi-role SaaS platform using **React, TypeScript, Express, Prisma ORM, PostgreSQL, and Socket.IO** supporting Student, Faculty, and Administrator workflows.
- Implemented secure authentication with **bcrypt** password hashing, **JWT access tokens**, **rotating HttpOnly refresh sessions** with token-reuse revocation, invitation-based onboarding, and server-side object-level authorization.
- Engineered **race-free event registration and FIFO waitlist promotion** using PostgreSQL transactions (`SELECT ... FOR UPDATE`), paired with SHA-256 hashed single-use QR check-in token validation.
- Built a **real-time collaboration suite** with Socket.IO JWT handshake authentication, database-verified room membership, typing indicators, online presence tracking, and authenticated file attachments.
- Designed **CampusAI**, a server-side retrieval-augmented assistant using **Gemini API** with pre-retrieval role/department access filtering, prompt-injection boundaries, and deterministic fallback mode when AI services are unavailable.
- Automated verification with **Vitest, Supertest, and Playwright** end-to-end tests covering RBAC enforcement, complaint lifecycles, attendance tracking, real-time messaging, and responsive layouts.

## 3. Technical Interview Preparation Guide

### Q1: How do you prevent race conditions when two students register for the last seat of an event?
- **Answer**: `POST /api/v1/events/:id/register` executes inside `prisma.$transaction` and begins with `SELECT id, capacity, status, "registrationDeadline", title FROM "Event" WHERE id = $1 FOR UPDATE`. PostgreSQL acquires a row-level exclusive lock on that event until the transaction commits, serializing concurrent registrations so the count check and `REGISTERED` vs `WAITLISTED` decision cannot overbook capacity.

### Q2: How is your refresh token flow hardened against XSS and token theft?
- **Answer**: Access tokens expire in 15 minutes. Refresh tokens are 40-byte opaque secrets stored SHA-256 hashed in the `RefreshSession` table and delivered in `HttpOnly`, `SameSite=Lax` cookies. Every refresh call rotates the token (revoking the old record and creating a new one). If an already-revoked token is replayed, the server detects reuse and revokes all active sessions for that user.

### Q3: How do you ensure CampusAI cannot leak private student records or restricted Admin policies?
- **Answer**: Access control is enforced **before retrieval** at the database query layer—not in the prompt. `retrieveAuthorizedContext` queries only `KnowledgeDocument` rows whose `allowedRoles` array includes `req.user.role` and whose `departmentId` matches or is null, plus audience-scoped announcements and approved events. Private complaints, submissions, and unrelated student records are never queried or passed to the model. Retrieved snippets are also wrapped in `<retrieved_context>` tags with instructions treating them as untrusted data.

### Q4: How do you keep private file uploads protected?
- **Answer**: Uploads are validated with Multer for extension and MIME allowlists, renamed with UUIDs, and stored outside public static directories. Downloads go through `/api/v1/files/:filename`, which authenticates the user and checks object-level ownership (e.g., complaint owner/assignee, course faculty/student owner, or conversation member) before calling `res.sendFile`.

### Q5: What happens if `GEMINI_API_KEY` is missing or rate-limited?
- **Answer**: Both `generateCampusAiResponse` and `suggestComplaintClassification` wrap Gemini REST calls with a strict timeout (`AbortSignal.timeout`) and fall back gracefully: CampusAI returns grounded answers directly from retrieved authorized chunks with citations, and complaint categorization falls back to a deterministic keyword classifier while preserving staff override controls.
