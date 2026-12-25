import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { randomUUID } from 'node:crypto';
import { rotateRefreshSession } from '../src/modules/auth/auth.service';
import { hashToken } from '../src/utils/crypto';

const app = createApp();

let studentToken = '';
let student2Token = '';
let facultyToken = '';
let adminToken = '';

describe('Integration Tests — API Auth, RBAC, Privacy, Concurrency & Persistence', () => {
  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    await prisma.$connect();

    const [s1, s2, f1, a1] = await Promise.all([
      request(app).post('/api/v1/auth/login').send({ email: 'aarav.sharma@campusconnect.edu', password: 'Student@123' }),
      request(app).post('/api/v1/auth/login').send({ email: 'ananya.iyer@campusconnect.edu', password: 'Student@123' }),
      request(app).post('/api/v1/auth/login').send({ email: 'priya.menon@campusconnect.edu', password: 'Faculty@123' }),
      request(app).post('/api/v1/auth/login').send({ email: 'vikram.rao@campusconnect.edu', password: 'Admin@123' }),
    ]);

    studentToken = s1.body.data.accessToken;
    student2Token = s2.body.data.accessToken;
    facultyToken = f1.body.data.accessToken;
    adminToken = a1.body.data.accessToken;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('consumes a refresh token once even when two rotations race', async () => {
    const user = await prisma.user.create({
      data: {
        email: `refresh-test-${randomUUID()}@campusconnect.edu`,
        fullName: 'Refresh Test',
        status: 'ACTIVE',
      },
    });
    try {
      const rawRefreshToken = randomUUID();
      await prisma.refreshSession.create({
        data: {
          userId: user.id,
          tokenHash: hashToken(rawRefreshToken),
          expiresAt: new Date(Date.now() + 60_000),
        },
      });
      const results = await Promise.allSettled([
        rotateRefreshSession({ rawRefreshToken }),
        rotateRefreshSession({ rawRefreshToken }),
      ]);
      const succeeded = results.filter((result) => result.status === 'fulfilled');
      const rejected = results.filter((result) => result.status === 'rejected');
      expect(succeeded).toHaveLength(1);
      expect(rejected).toHaveLength(1);
      expect(rejected[0]).toMatchObject({ reason: { statusCode: 401, code: 'SESSION_REVOKED' } });

      // Replay must not leave a second valid refresh session (or the successor).
      expect(await prisma.refreshSession.count({ where: { userId: user.id } })).toBe(2);
      expect(await prisma.refreshSession.count({
        where: { userId: user.id, revokedAt: null },
      })).toBe(0);
    } finally {
      await prisma.user.delete({ where: { id: user.id } });
    }
  });

  it('rejects unauthenticated requests to protected endpoints', async () => {
    const res = await request(app).get('/api/v1/auth/me');
    expect(res.status).toBe(401);
  });

  it('returns field-level validation issues for malformed login input', async () => {
    const res = await request(app).post('/api/v1/auth/login').send({ email: 'not-an-email', password: '' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.map(({ path }: { path: string }) => path)).toEqual(['email', 'password']);
  });

  it('consumes a password reset token at most once under concurrent requests', async () => {
    const user = await prisma.user.create({
      data: { email: 'reset-race-' + Date.now() + '@example.test', fullName: 'Fictional Reset Test', status: 'ACTIVE' },
    });
    try {
      const issue = await request(app).post('/api/v1/auth/forgot-password').send({ email: user.email });
      expect(issue.status).toBe(200);
      const token = issue.body.data.devResetToken;
      expect(token).toBeTruthy();
      const results = await Promise.all([
        request(app).post('/api/v1/auth/reset-password').send({ token, password: 'FirstPassword1' }),
        request(app).post('/api/v1/auth/reset-password').send({ token, password: 'SecondPassword2' }),
      ]);
      expect(results.map((res) => res.status).sort()).toEqual([200, 400]);
    } finally {
      await prisma.user.delete({ where: { id: user.id } });
    }
  });

  it('prevents students and faculty from accessing Admin endpoints (RBAC)', async () => {
    const sRes = await request(app).get('/api/v1/admin/users').set('Authorization', `Bearer ${studentToken}`);
    expect(sRes.status).toBe(403);

    const fRes = await request(app).get('/api/v1/admin/users').set('Authorization', `Bearer ${facultyToken}`);
    expect(fRes.status).toBe(403);

    const aRes = await request(app).get('/api/v1/admin/users').set('Authorization', `Bearer ${adminToken}`);
    expect(aRes.status).toBe(200);
    expect(aRes.body.data.users.length).toBeGreaterThanOrEqual(5);
  });

  it('protects complaint privacy between students and allows Admin assignment + status update', async () => {
    const createRes = await request(app)
      .post('/api/v1/complaints')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        title: 'Integration Test Lab Projector Issue',
        description: 'Projector in CS-105 does not power on before morning lab.',
      });

    expect(createRes.status).toBe(201);
    const complaintId = createRes.body.data.complaint.id;

    // Student 2 must be blocked from reading Student 1's private complaint
    const s2Read = await request(app)
      .get(`/api/v1/complaints/${complaintId}`)
      .set('Authorization', `Bearer ${student2Token}`);
    expect(s2Read.status).toBe(403);

    // Admin assigns and moves to RESOLVED
    const assignRes = await request(app)
      .patch(`/api/v1/complaints/${complaintId}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ priority: 'HIGH', note: 'Assigned in integration test' });
    expect(assignRes.status).toBe(200);
    expect(assignRes.body.data.complaint.status).toBe('ASSIGNED');

    const resolveRes = await request(app)
      .patch(`/api/v1/complaints/${complaintId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'RESOLVED', note: 'Replaced cable' });
    expect(resolveRes.status).toBe(200);

    // Cleanup test ticket
    await prisma.complaint.delete({ where: { id: complaintId } });
  });

  it('enforces announcement role/audience restrictions', async () => {
    const studentView = await request(app).get('/api/v1/announcements').set('Authorization', `Bearer ${studentToken}`);
    expect(studentView.status).toBe(200);
    const titles = studentView.body.data.announcements.map((a: { title: string }) => a.title);
    expect(titles).not.toContain('Faculty Grade Submission Portal Guidelines');

    const facultyView = await request(app).get('/api/v1/announcements').set('Authorization', `Bearer ${facultyToken}`);
    const facultyTitles = facultyView.body.data.announcements.map((a: { title: string }) => a.title);
    expect(facultyTitles).toContain('Faculty Grade Submission Portal Guidelines');
  });

  it('handles transactional event capacity, waitlist, and single-use QR check-in', async () => {
    const now = Date.now();
    const evtRes = await request(app)
      .post('/api/v1/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Capacity-1 Test Event',
        description: 'Testing transactional registration and single-use QR validation.',
        category: 'Technical',
        location: 'Room 101',
        startTime: new Date(now + 48 * 3600 * 1000).toISOString(),
        endTime: new Date(now + 50 * 3600 * 1000).toISOString(),
        registrationDeadline: new Date(now + 24 * 3600 * 1000).toISOString(),
        capacity: 1,
      });

    expect(evtRes.status).toBe(201);
    const eventId = evtRes.body.data.event.id;

    // Student 1 registers -> REGISTERED with qrToken
    const r1 = await request(app).post(`/api/v1/events/${eventId}/register`).set('Authorization', `Bearer ${studentToken}`);
    expect(r1.status).toBe(201);
    expect(r1.body.data.registration.status).toBe('REGISTERED');
    const qrToken = r1.body.data.registration.qrToken;

    // Duplicate registration rejected
    const dup = await request(app).post(`/api/v1/events/${eventId}/register`).set('Authorization', `Bearer ${studentToken}`);
    expect(dup.status).toBe(409);

    // Student 2 registers -> WAITLISTED because capacity is 1
    const r2 = await request(app).post(`/api/v1/events/${eventId}/register`).set('Authorization', `Bearer ${student2Token}`);
    expect(r2.status).toBe(201);
    expect(r2.body.data.registration.status).toBe('WAITLISTED');

    // Concurrent scans must yield a single attendance record and a predictable conflict.
    const scan = () => request(app)
      .post(`/api/v1/events/${eventId}/check-in`)
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({ qrToken });
    const scans = await Promise.all([scan(), scan()]);
    expect(scans.map((response) => response.status).sort()).toEqual([200, 409]);
    expect(await prisma.eventCheckIn.count({ where: { eventId } })).toBe(1);
    expect((await scan()).status).toBe(409);

    await prisma.event.delete({ where: { id: eventId } });
  });

  it('enforces CampusAI access control before document retrieval', async () => {
    // Student asking about admin-only vendor budget threshold should not receive the ADMIN-only KB doc
    const aiRes = await request(app)
      .post('/api/v1/ai/chat')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ message: 'What is the emergency facility vendor budget threshold SOP?' });
    expect(aiRes.status).toBe(200);
    const citedTitles = aiRes.body.data.citations.map((c: { title: string }) => c.title);
    expect(citedTitles).not.toContain('Restricted Administrative Escalation & Audit SOP (Admin Only)');
  });
});
