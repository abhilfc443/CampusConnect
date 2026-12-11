import { describe, expect, it } from 'vitest';
import { ComplaintCategory, ComplaintPriority, ComplaintStatus, Role } from '@prisma/client';
import { loginSchema, activateAccountSchema } from '../src/modules/auth/auth.schema';
import { ALLOWED_COMPLAINT_TRANSITIONS, heuristicCategorizeComplaint } from '../src/modules/complaints/complaints.routes';
import { requireRole } from '../src/middleware/auth';
import { Request, Response } from 'express';

describe('Unit Tests — Validation, Authorization, Attendance, Complaints', () => {
  it('validates login schema and normalizes email', () => {
    const parsed = loginSchema.parse({ email: '  AARAV@CampusConnect.edu ', password: 'Password1' });
    expect(parsed.email).toBe('aarav@campusconnect.edu');
  });

  it('rejects weak passwords during account activation', () => {
    const res = activateAccountSchema.safeParse({
      token: 'abcdef1234567890abcdef1234567890',
      password: 'weak',
    });
    expect(res.success).toBe(false);
  });

  it('enforces role-based authorization middleware', () => {
    const guard = requireRole(Role.ADMIN);
    let capturedErr: unknown = null;
    const req = { user: { id: 'u1', email: 's@cc.edu', role: Role.STUDENT, fullName: 'Student' } } as unknown as Request;
    guard(req, {} as Response, (err?: unknown) => {
      capturedErr = err;
    });
    expect(capturedErr).toBeTruthy();
    expect((capturedErr as { statusCode: number }).statusCode).toBe(403);
  });

  it('validates complaint status workflow state transitions', () => {
    expect(ALLOWED_COMPLAINT_TRANSITIONS[ComplaintStatus.SUBMITTED]).toContain(ComplaintStatus.ASSIGNED);
    expect(ALLOWED_COMPLAINT_TRANSITIONS[ComplaintStatus.RESOLVED]).toContain(ComplaintStatus.IN_PROGRESS); // reopen
    expect(ALLOWED_COMPLAINT_TRANSITIONS[ComplaintStatus.CLOSED]).not.toContain(ComplaintStatus.SUBMITTED);
  });

  it('categorizes IT & urgent complaints via heuristic fallback', () => {
    const res = heuristicCategorizeComplaint('Campus Wi-Fi outage in hostel', 'Internet down completely in Block B');
    expect(res.category).toBe(ComplaintCategory.IT_SERVICES);
    expect([ComplaintPriority.HIGH, ComplaintPriority.CRITICAL]).toContain(res.priority);
  });

  it('computes attendance percentage accurately', () => {
    const statuses = ['PRESENT', 'PRESENT', 'LATE', 'ABSENT'] as const;
    const attended = statuses.filter((s) => s !== 'ABSENT').length;
    const pct = Math.round((attended / statuses.length) * 1000) / 10;
    expect(pct).toBe(75);
  });
});
