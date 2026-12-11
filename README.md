# CampusConnect — Intelligent Campus Management & Collaboration Platform

> A full-stack, multi-role digital campus SaaS platform uniting academic management, role-scoped announcements, transactionally safe event registration with QR check-in, SLA-monitored grievance resolution, Socket.IO real-time messaging, and access-controlled CampusAI assistance.

---

## 1. Problem Statement & Solution

### Problem
Educational institutions commonly operate across disconnected tools: email threads for announcements, spreadsheets for attendance, physical notice boards, ad-hoc chat groups, and manual complaint forms. This fragmentation causes missed deadlines, duplicate administrative effort, opaque grievance status, and weak visibility into campus operations.

### Solution
**CampusConnect** consolidates Student, Faculty, and Administrator workflows into a single, role-aware web application backed by a normalized PostgreSQL database, real-time WebSocket communication, and retrieval-augmented AI assistance.

---

## 2. Core Features

- **Role-Based Portals (`STUDENT`, `FACULTY`, `ADMIN`)**: Tailored dashboards, navigation, and server-side object-level authorization.
- **Academic Management**: Course enrollments, weekly timetables, faculty attendance recording, subject-wise attendance summaries, assignment submissions, grading with feedback, resource uploads, and CSV attendance exports.
- **Announcements Module**: Campus-, department-, semester-, and role-targeted notices with priority levels, pinning, expiration filtering, read tracking, bookmarks, and AI summarization.
- **Campus Events & QR Check-In**: Event proposal & admin approval workflow, race-free PostgreSQL row-locked registration, automatic FIFO waitlist promotion, unique single-use QR check-in tokens, attendance tracking, feedback, and event analytics.
- **Intelligent Grievance Desk**: Ticket numbers, strict privacy isolation, SLA overdue tracking, status workflow (`SUBMITTED → UNDER_REVIEW → ASSIGNED → IN_PROGRESS → RESOLVED → CLOSED` + Reopen), internal vs. public comments, resolution ratings, and Gemini AI categorization with heuristic fallback.
- **Real-Time Collaboration (Socket.IO)**: Authenticated WebSocket rooms for direct messages, department forums, course channels, and group discussions with typing indicators, online presence, read timestamps, and authorized file attachments.
- **CampusAI Assistant**: Access-controlled retrieval-augmented Q&A grounded in campus knowledge-base documents, announcements, and approved events with source citations and graceful fallback when `GEMINI_API_KEY` is absent.
- **Analytics & Reporting**: Live PostgreSQL-backed Recharts visualizations for attendance trends, department counts, complaint distributions, event capacity utilization, and CSV exports, with a demo badge on demo deployments.

---

## 3. Technology Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 18, TypeScript (strict), Vite, Tailwind CSS, Radix UI primitives, Lucide Icons, Framer Motion, React Router, TanStack Query, React Hook Form, Zod, Recharts, Socket.IO Client, `qrcode.react` |
| **Backend** | Node.js, Express.js, TypeScript, Prisma ORM, PostgreSQL, Socket.IO, Zod, JWT + bcrypt, Multer, Helmet, CORS, Express Rate Limit, Swagger/OpenAPI |
| **AI** | Google Gemini API (server-side REST integration) + grounded retrieval & heuristic fallback |
| **Testing & DevOps** | Vitest, Supertest, Playwright, Docker & Docker Compose, GitHub Actions, Vercel & Render configs |

---

## 4. System Architecture

```mermaid
flowchart TB
  Browser[React + TypeScript SPA] -->|REST + HttpOnly Cookies| API[Express + TypeScript API]
  Browser <-->|JWT-Authenticated WebSockets| Socket[Socket.IO Server]
  API --> Auth[JWT + Rotating Refresh Sessions]
  API --> RBAC[Role & Object-Level Auth Middleware]
  API --> Prisma[Prisma ORM]
  Socket --> Prisma
  Prisma --> PG[(PostgreSQL Database)]
  API --> Files[Authorized File Store]
  API --> AI[CampusAI RAG Service]
  AI -->|When Configured| Gemini[Gemini API]
  AI -->|Fallback| Grounded[Grounded Retrieval & Heuristics]
```

See [docs/architecture.md](docs/architecture.md) and [docs/testing-and-erd.md](docs/testing-and-erd.md) for the full Entity Relationship Diagram, concurrency model, and trade-offs.

---

## 5. Application Screenshots

*(Captured from the live running application via Playwright)*

| Landing Page | Student Dashboard |
| --- | --- |
| ![Landing Page](docs/screenshots/landing-page.png) | ![Student Dashboard](docs/screenshots/student-dashboard.png) |

| Faculty Academics | Event QR Check-In Pass |
| --- | --- |
| ![Faculty Academics](docs/screenshots/faculty-academics.png) | ![Event QR Pass](docs/screenshots/event-qr-pass.png) |

| Real-Time Messaging | CampusAI Assistant |
| --- | --- |
| ![Real-Time Messaging](docs/screenshots/realtime-messaging.png) | ![CampusAI](docs/screenshots/campus-ai.png) |

| Analytics Dashboard |
| --- |
| ![Analytics Dashboard](docs/screenshots/analytics-dashboard.png) |

---

## 6. Local Setup Instructions

### Prerequisites
- Node.js 20+
- PostgreSQL 16+ (or Docker Desktop, or use the built-in `npm run db:local` embedded PostgreSQL launcher)

### Quick Start (Local Node + Embedded/Local PostgreSQL)
```bash
# 1. Clone and configure environment
cp .env.example .env

# 2. Install root, backend, and frontend dependencies
npm install
npm --prefix backend install
npm --prefix frontend install

# 3. Start PostgreSQL (if not using an external/Docker Postgres instance)
npm run db:local

# 4. Run database migrations & seed fictional demo data
npm --prefix backend run prisma:generate
# Load root .env for both Prisma CLI and the seed process.
node --env-file=.env -e 'require("node:child_process").execSync("npm run db:setup-demo", { stdio: "inherit" })'

# 5. Start Backend API (port 5000) and Frontend (port 5173)
npm --prefix backend run dev
npm --prefix frontend run dev
```

### Quick Start (Docker Compose)
```bash
docker compose up --build
```
- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:5000/api/v1`
- Swagger OpenAPI Docs: `http://localhost:5000/api/docs`

---

## 7. Demo Accounts (Fictional Demonstration Data)

All accounts below use fictional profiles and records. Seed a disposable database only. An existing demo database can be reset with `RESET_DEMO_DATA=true` when running the seed command. Reset replaces its records. Set `DEMO_MODE=true` on the demo backend to display a demo-data badge in analytics. For a production-built frontend connected to an isolated demo database, set `VITE_DEMO_MODE=true` to show the demo login panel.

Demo accounts:

| Role | Email | Password |
| --- | --- | --- |
| **Administrator** | `vikram.rao@campusconnect.edu` | `Admin@123` |
| **Faculty** | `priya.menon@campusconnect.edu` | `Faculty@123` |
| **Student** | `aarav.sharma@campusconnect.edu` | `Student@123` |

---

## 8. Environment Variables

See `.env.example` for the complete template:
- `DATABASE_URL`: PostgreSQL connection string (compatible with Docker, local PostgreSQL, Neon, and Supabase).
- `JWT_ACCESS_SECRET` & `JWT_REFRESH_SECRET`: Strong secrets used for signing access tokens and verifying sessions.
- `FRONTEND_URL`: Allowed CORS origin for API and Socket.IO (`http://localhost:5173` in development).
- `GEMINI_API_KEY` *(optional)*: Server-side Gemini API key. If omitted, CampusAI and complaint classification use grounded retrieval and deterministic heuristic fallbacks.
- `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS` *(optional)*: External email delivery credentials.

---

## 9. Testing

```bash
# Backend Unit + Supertest Integration Tests
npm --prefix backend test

# Frontend Component Unit Tests
npm --prefix frontend test

# Playwright End-to-End Suite (requires API + Frontend running)
npx playwright test
```

---

## 10. Deployment Guide

- **Frontend (Vercel)**: Deploy `frontend/` using `frontend/vercel.json` SPA rewrites and set `VITE_API_URL=https://api.example.edu/api/v1` and `VITE_SOCKET_URL=https://api.example.edu`. Use HTTPS frontend and API domains under the same site (for example, `campus.example.edu` and `api.example.edu`) so the refresh cookie works across page reloads. The supplied Docker frontend also supports a same-origin API and Socket.IO proxy.
- **Backend (Render)**: Deploy using root `render.yaml` (`rootDir: backend`, `npm run build`, `npm run prisma:deploy && npm start`, health check `/api/v1/health`).
- **Database (Neon / Supabase)**: Provision PostgreSQL and provide a connection with migration privileges as `DATABASE_URL`. Use a direct connection when the provider’s pooler cannot run Prisma migrations.
- Set `FRONTEND_URL` to the exact HTTPS origin of the web app and configure two distinct generated JWT secrets. Mount persistent storage for uploads if the deployment must retain attachments across restarts. Reserve demo accounts for an isolated environment.
- To provision the first administrator, run `npm run admin:bootstrap` from the built backend with `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_NAME` set. Run it in a private shell after migration and open the one-hour activation link privately to set the password. Capture the link before closing the shell.
- After rollout, verify `/api/v1/health`, sign in with a provisioned account and reload the dashboard, send a real-time message, and upload and download an attachment.

---

## 11. Security Considerations & Known Limitations

### Security Controls Implemented
- `bcrypt` password hashing and short-lived JWT access tokens (`15m`).
- Rotating opaque refresh tokens stored SHA-256 hashed in `RefreshSession` via `HttpOnly`, `SameSite=Lax` cookies with reuse detection.
- Server-side role checks and object-level ownership checks on complaints, submissions, messages, and private file downloads.
- Helmet security headers, strict CORS origin checks, auth rate limiting, Multer file type/size validation, and audit logging.

### Known Limitations
- Local file uploads reside on local disk (`backend/uploads/`) unless replaced with S3/R2 object storage for multi-instance horizontal scaling.
- CampusAI retrieval uses PostgreSQL keyword/term scoring rather than vector embeddings (`pgvector`).
- Password reset currently issues tokens without delivering email. Development can expose the token for local testing. Production requires an email delivery integration for self-service password resets.

---

## 12. Future Enhancements
- Upgrade `DocumentChunk` retrieval to `pgvector` semantic embeddings.
- Add S3/Cloudflare R2 signed URL storage adapter for uploads.
- Add automated scheduled digest emails when an SMTP/Resend provider is configured.
- Add route-level code splitting for Recharts and heavy admin modules.
