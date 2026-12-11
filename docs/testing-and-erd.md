# CampusConnect — Entity Relationship & Testing Strategy

## 1. Entity Relationship Diagram

```mermaid
erDiagram
  User ||--o| StudentProfile : has
  User ||--o| FacultyProfile : has
  User ||--o{ RefreshSession : owns
  User ||--o{ Notification : receives
  User ||--o{ AuditLog : triggers
  Department ||--o{ StudentProfile : contains
  Department ||--o{ FacultyProfile : contains
  Department ||--o{ Course : offers
  Semester ||--o{ StudentProfile : enrolls
  Semester ||--o{ Course : schedules
  Course ||--o{ Enrollment : has
  StudentProfile ||--o{ Enrollment : registers
  FacultyProfile ||--o{ FacultyAssignment : teaches
  Course ||--o{ FacultyAssignment : assigned_to
  Course ||--o{ TimetableSlot : scheduled_in
  Course ||--o{ AttendanceSession : tracks
  AttendanceSession ||--o{ AttendanceRecord : records
  Course ||--o{ Assignment : defines
  Assignment ||--o{ Submission : receives
  Course ||--o{ AcademicResource : provides
  User ||--o{ Announcement : authors
  Announcement ||--o{ AnnouncementRead : tracked_by
  User ||--o{ Event : organizes
  Event ||--o{ EventRegistration : accepts
  EventRegistration ||--o| EventCheckIn : redeems
  User ||--o{ Complaint : submits
  Complaint ||--o{ ComplaintComment : discusses
  Complaint ||--o{ ComplaintStatusHistory : logs
  Conversation ||--o{ ConversationMember : includes
  Conversation ||--o{ Message : stores
  KnowledgeDocument ||--o{ DocumentChunk : splits_into
```

## 2. Testing Strategy

1. **Unit Tests (`backend/tests/unit.test.ts`, `frontend/src/tests/app.test.tsx`)**
   - Zod validation schemas (email normalization, password complexity).
   - RBAC middleware authorization checks.
   - Complaint status state-machine transition rules.
   - Heuristic complaint classification fallback and attendance calculations.
   - Core UI component rendering.
2. **Integration Tests (`backend/tests/integration.test.ts`)**
   - Real Supertest HTTP requests against the Express app and PostgreSQL database.
   - Unauthenticated `401` and cross-role `403` enforcement.
   - Complaint privacy isolation between students + Admin assignment/resolution.
   - Role-scoped announcement filtering.
   - Transactional event capacity locking, duplicate rejection, waitlist placement, and single-use QR check-in enforcement.
   - CampusAI access control preventing restricted KB retrieval by students.
3. **End-to-End Tests (`e2e/campusconnect.spec.ts`)**
   - Automated Playwright suite executing all 13 user workflows across Student, Faculty, and Admin sessions, including two-browser real-time Socket.IO messaging and mobile viewport navigation.

## 3. Release verification

### Run locally

1. Configure a disposable PostgreSQL database through `DATABASE_URL`, generate Prisma, and seed the fictional records with `npm run db:setup-demo`.
2. Run `npm run build`, `npm run test:frontend`, and `npm run test:backend`. The backend tests require the migrated disposable database.
3. Run the API and frontend with matching origins. For a production frontend build, set `VITE_API_URL`, `VITE_SOCKET_URL`, and `VITE_DEMO_MODE=true` before building the isolated demo frontend.
4. Run `npm run test:e2e`. For bundled Playwright Chromium, run `npx playwright install chromium` and set `PLAYWRIGHT_CHROMIUM_PATH` to `node -p "require('@playwright/test').chromium.executablePath()"`. Set `PLAYWRIGHT_BASE_URL` when using a different port.

Playwright retains traces on failure and writes screenshots under `test-results`, unless `E2E_SCREENSHOT_DIR` is set. Keep traces and all authentication artifacts private. The QR screenshot masks the value and artwork.

### Event check-in timing

The Stage 3 failure hit the 45-second test budget during auto-wait for the validation button. The test had not reached API response verification. Stage 4 keeps the timeout, removes serial sign-outs and relogins from that scenario, and uses separate faculty, administrator, and student sessions. Named steps isolate failures to creation, approval, registration, or redemption. The final step observes the POST response and verifies the attendee shown in the UI. Backend integration coverage separately checks single-use redemption and transactional registration. The real-time upload test uses a unique filename per run so persisted messages from earlier checks cannot satisfy the download assertion.

### Accessibility and responsive review

The review uses Chromium at 1440px, 820px, and 390px in both Mocha modes. Keyboard checks include the skip link, schedule and chart interaction, dialog focus trapping and Escape dismissal, focus return, and reduced motion. Automated checks use axe WCAG A and AA rules on the rendered pages. The contrast review samples gradient stops, composited backgrounds, input edges, and focus indicators rather than relying on axe to interpret complex backgrounds.

| Sampled pairing | Minimum measured contrast |
| --- | --- |
| Dark text on the champagne gradient | 9.86:1 |
| Secondary text over the espresso hero and its radial wash | 7.52:1 |
| Muted text on light and dark raised surfaces | 5.53:1 |
| Light and dark input boundaries against surrounding surfaces | 5.68:1 |
| Faculty outline control against the champagne gradient | 4.26:1 |
| Light and dark focus ring against app surfaces | 6.28:1 |

These checks support review of the sampled paths. They do not certify the application as WCAG-conformant. Axe may leave gradients or overlays for manual inspection, and the browser accessibility tree does not verify how a specific screen reader speaks or navigates the interface.
