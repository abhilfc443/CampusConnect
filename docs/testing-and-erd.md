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
