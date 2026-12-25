# ![CampusConnect · Campus management](.github/campusconnect.svg)

[**All projects**](https://github.com/abhilfc443/Projects/blob/main/PORTFOLIO.md)  /  [FinSight](https://github.com/abhilfc443/Project) · [RoleLens](https://github.com/abhilfc443/Projects) · **CampusConnect**

**CampusConnect** brings coursework, campus events, announcements and messaging into one app. Students, faculty and administrators each get a dashboard and permissions tailored to their role.

[Screenshots](#5-application-screenshots) · [Local setup](#6-local-setup-instructions) · [Demo accounts](#7-demo-accounts-fictional-demonstration-data) · [Tests](#9-testing) · [Download ZIP](https://codeload.github.com/abhilfc443/CampusConnect/zip/refs/heads/main)

## 1. Project tour

Follow an event from registration to check-in. When two students request the last seat, the API locks the event row while it checks capacity. The next student joins the waitlist. A cancellation frees up a place for the first person in line.

| Start here | What to look for |
| --- | --- |
| [Web app](frontend/src) | React and TypeScript dashboards, course pages and real-time conversations |
| [API modules](backend/src/modules) | Access checks, announcements, academic records, complaints and campus search |
| [Event registration](backend/src/modules/events/events.routes.ts) | PostgreSQL transactions, waitlist promotion and single-use QR passes |
| [Database schema](backend/prisma/schema.prisma) | Prisma models and relationships across the campus |
| [Architecture](docs/architecture.md) · [Testing](docs/testing-and-erd.md) | System design, database diagram and test coverage |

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

The Mocha release captures show the running application with fictional campus records. Dark mode is the initial default, and the app remembers a user’s light or dark preference.

![CampusConnect landing page](docs/screenshots/release/landing.webp)

| Student workspace | Faculty workspace | Administrator workspace |
| --- | --- | --- |
| ![Student dashboard](frontend/public/product/student.webp) | ![Faculty dashboard](frontend/public/product/faculty.webp) | ![Administrator dashboard](frontend/public/product/administrator.webp) |

[Browse the full screenshot gallery](docs/screenshots/release/README.md).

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
npm ci
npm --prefix backend ci
npm --prefix frontend ci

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

All accounts below use fictional profiles and records. Demo builds default to dark mode and retain a user’s theme selection. Seed a disposable database only. An existing demo database can be reset with `RESET_DEMO_DATA=true` when running the seed command. Reset replaces its records. Set `DEMO_MODE=true` on the demo backend to display a demo-data badge in analytics. For a production-built frontend connected to an isolated demo database, set `VITE_DEMO_MODE=true` to show the demo login panel.

Demo accounts:

| Role | Email | Password |
| --- | --- | --- |
| **Administrator** | `vikram.rao@campusconnect.edu` | `Admin@123` |
| **Faculty** | `priya.menon@campusconnect.edu` | `Faculty@123` |
| **Student** | `aarav.sharma@campusconnect.edu` | `Student@123` |

---

## 8. Environment Variables

See [the environment template](.env.example) for local defaults.
- `DATABASE_URL`: PostgreSQL connection string (compatible with Docker, local PostgreSQL, Neon, and Supabase).
- `JWT_ACCESS_SECRET` & `JWT_REFRESH_SECRET`: Strong secrets used for signing access tokens and verifying sessions.
- `FRONTEND_URL`: Allowed CORS origin for API and Socket.IO (`http://localhost:5173` in development).
- `GEMINI_API_KEY` *(optional)*: Server-side Gemini API key. If omitted, CampusAI and complaint classification use grounded retrieval and deterministic heuristic fallbacks.
- `SMTP_*` variables are reserved for a future mail transport. See the deployment guide for password-reset delivery requirements.

---

## 9. Testing

```bash
# Backend unit and Supertest tests use a migrated and seeded test database.
# Export DATABASE_URL for that database when it differs from your local .env.
npm run test:backend

# Frontend Component Unit Tests
npm --prefix frontend test

# Browser scenarios require a running frontend and API with a disposable demo database.
npm run test:e2e

# TypeScript and production bundles
npm run build
```

---

Use `PLAYWRIGHT_BASE_URL` for a separate test instance, `PLAYWRIGHT_CHROMIUM_PATH` to select a local Chromium binary, and `E2E_SCREENSHOT_DIR` to redirect captures from `test-results/screenshots`. By default, Playwright uses installed Google Chrome. The suite creates events, complaints, sessions, and attachments. Run it against a disposable demo database. See [testing instructions and release evidence](docs/testing-and-erd.md#3-release-verification) and [project status](PROJECT_STATUS.md).

## 10. Deployment Guide

The [deployment guide](docs/deployment.md) covers Vercel, Render, Neon, first-admin activation, demo isolation, Gemini configuration, password-reset delivery, and staging checks.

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
- Development supports locally issued reset tokens. Hosted production requires an email delivery integration for self-service password resets. Until then, the reset screen directs users to their campus administrator.

---

## 12. Future Enhancements
- Upgrade `DocumentChunk` retrieval to `pgvector` semantic embeddings.
- Add S3/Cloudflare R2 signed URL storage adapter for uploads.
- Add automated scheduled digest emails when an SMTP/Resend provider is configured.
