import { Express } from 'express';
import swaggerUi from 'swagger-ui-express';

const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'CampusConnect API',
    version: '1.0.0',
    description:
      'RESTful API documentation for CampusConnect — Intelligent Campus Management & Collaboration Platform.',
  },
  servers: [{ url: '/api/v1', description: 'API v1' }],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
  },
  security: [{ bearerAuth: [] }],
  tags: [
    { name: 'Health', description: 'Service and database health checks' },
    { name: 'Auth', description: 'Authentication, sessions, activation, password reset, and profile' },
    { name: 'Admin', description: 'User, department, semester, course, timetable, and settings administration' },
    { name: 'Academics', description: 'Courses, attendance, assignments, submissions, and resources' },
    { name: 'Announcements', description: 'Role/department/semester-scoped announcements and bookmarks' },
    { name: 'Events', description: 'Event lifecycle, transactional registration, waitlist, and QR check-in' },
    { name: 'Complaints', description: 'Grievance tickets, status workflow, comments, and AI categorization' },
    { name: 'Messaging', description: 'Authorized real-time conversations and message history' },
    { name: 'Notifications', description: 'Centralized real-time and persistent notifications' },
    { name: 'CampusAI', description: 'Access-controlled RAG campus assistant and knowledge base' },
    { name: 'Analytics', description: 'Database-backed analytics and CSV exports' },
  ],
  paths: {
    '/health': {
      get: {
        tags: ['Health'],
        summary: 'Check API and PostgreSQL readiness',
        security: [],
        responses: { 200: { description: 'Healthy' } },
      },
    },
    '/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Sign in with email and password',
        security: [],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password'],
                properties: {
                  email: { type: 'string', example: 'aarav.sharma@campusconnect.edu' },
                  password: { type: 'string', example: 'Student@123' },
                },
              },
            },
          },
        },
        responses: { 200: { description: 'Authenticated with JWT & HttpOnly refresh cookie' } },
      },
    },
    '/auth/me': {
      get: { tags: ['Auth'], summary: 'Get authenticated user profile', responses: { 200: { description: 'Current user' } } },
    },
    '/auth/refresh': {
      post: { tags: ['Auth'], summary: 'Rotate refresh token and issue new access token', security: [], responses: { 200: { description: 'Tokens rotated' } } },
    },
    '/auth/logout': {
      post: { tags: ['Auth'], summary: 'Revoke current refresh session', responses: { 200: { description: 'Logged out' } } },
    },
    '/admin/users': {
      get: { tags: ['Admin'], summary: 'List/search/paginate users (Admin only)', responses: { 200: { description: 'Paginated user list' } } },
      post: { tags: ['Admin'], summary: 'Create or invite a new user (Admin only)', responses: { 201: { description: 'User created with invite token' } } },
    },
    '/academics/courses': {
      get: { tags: ['Academics'], summary: 'List courses for the current user role', responses: { 200: { description: 'Course list' } } },
    },
    '/academics/attendance/sessions': {
      post: { tags: ['Academics'], summary: 'Record attendance session for an assigned course (Faculty/Admin)', responses: { 201: { description: 'Attendance recorded' } } },
    },
    '/announcements': {
      get: { tags: ['Announcements'], summary: 'List audience-filtered announcements', responses: { 200: { description: 'Announcements' } } },
      post: { tags: ['Announcements'], summary: 'Publish announcement (Faculty/Admin)', responses: { 201: { description: 'Announcement created' } } },
    },
    '/events': {
      get: { tags: ['Events'], summary: 'Discover campus events', responses: { 200: { description: 'Events list' } } },
      post: { tags: ['Events'], summary: 'Create event proposal (Faculty/Admin)', responses: { 201: { description: 'Event created' } } },
    },
    '/events/{id}/register': {
      post: { tags: ['Events'], summary: 'Transactionally register or waitlist for an event', responses: { 201: { description: 'Registered or waitlisted' } } },
    },
    '/events/{id}/check-in': {
      post: { tags: ['Events'], summary: 'Validate single-use QR check-in token (Faculty/Admin)', responses: { 200: { description: 'Checked in' } } },
    },
    '/complaints': {
      get: { tags: ['Complaints'], summary: 'List permitted complaints', responses: { 200: { description: 'Complaints list' } } },
      post: { tags: ['Complaints'], summary: 'Submit complaint with optional AI categorization', responses: { 201: { description: 'Complaint created' } } },
    },
    '/messaging/conversations': {
      get: { tags: ['Messaging'], summary: 'List authorized conversations', responses: { 200: { description: 'Conversations' } } },
    },
    '/ai/chat': {
      post: { tags: ['CampusAI'], summary: 'Query access-controlled CampusAI RAG assistant', responses: { 200: { description: 'AI response with citations' } } },
    },
    '/analytics/overview': {
      get: { tags: ['Analytics'], summary: 'Get real database-backed analytics (Admin/Faculty)', responses: { 200: { description: 'Analytics metrics' } } },
    },
  },
};

export function setupSwagger(app: Express) {
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec, { customSiteTitle: 'CampusConnect API Docs' }));
  app.get('/api/docs.json', (_req, res) => res.json(openApiSpec));
}
