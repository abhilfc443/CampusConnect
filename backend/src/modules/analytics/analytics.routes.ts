import { AttendanceStatus, ComplaintStatus, EventStatus, RegistrationStatus, Role } from '@prisma/client';
import { Router, Request, Response } from 'express';
import { prisma } from '../../config/prisma';
import { authenticate, requireRole } from '../../middleware/auth';
import { asyncHandler } from '../../utils/AppError';
import { sendSuccess } from '../../utils/response';

export const analyticsRouter = Router();

analyticsRouter.use(authenticate, requireRole(Role.ADMIN, Role.FACULTY));

function csvEscape(value: unknown): string {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

analyticsRouter.get(
  '/overview',
  asyncHandler(async (req: Request, res: Response) => {
    const days = Math.min(180, Math.max(7, Number(req.query.days) || 30));
    const now = new Date();
    const since = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
    const faculty = req.user!.role === Role.FACULTY;
    const facultyScope = faculty ? { facultyId: req.user!.facultyProfileId ?? { in: [] } } : {};

    // 1. Department-wise student counts
    const departments = await prisma.department.findMany({
      include: {
        _count: { select: { students: true, faculty: true, courses: true } },
      },
      orderBy: { code: 'asc' },
    });
    const departmentStats = departments.map((d) => ({
      code: d.code,
      name: d.name,
      students: d._count.students,
      faculty: d._count.faculty,
      courses: d._count.courses,
    }));

    // 2. Attendance trends from real AttendanceSession + AttendanceRecord
    const sessions = await prisma.attendanceSession.findMany({
      where: {
        date: { gte: since, lte: now },
        ...facultyScope,
      },
      orderBy: { date: 'asc' },
      include: {
        course: { select: { code: true } },
        records: { select: { status: true } },
      },
    });

    const attendanceTrend = sessions.filter((session) => session.records.length > 0).map((s) => {
      const total = s.records.length;
      const present = s.records.filter(
        (r) =>
          r.status === AttendanceStatus.PRESENT ||
          r.status === AttendanceStatus.LATE ||
          r.status === AttendanceStatus.EXCUSED
      ).length;
      return {
        date: s.date.toISOString().slice(0, 10),
        course: s.course.code,
        attendancePct: Math.round((present / total) * 1000) / 10,
        attendedStudents: present,
        totalStudents: total,
      };
    });

    // 3. Complaint Analytics (Admin gets campus-wide; Faculty gets assigned/dept)
    const complaintWhere =
      req.user!.role === Role.ADMIN
        ? { createdAt: { gte: since } }
        : {
            createdAt: { gte: since },
            OR: [
              { assignedToId: req.user!.id },
              ...(req.user!.departmentId ? [{ assignedDepartmentId: req.user!.departmentId }] : []),
            ],
          };

    const complaints = await prisma.complaint.findMany({
      where: complaintWhere,
      select: {
        category: true,
        status: true,
        priority: true,
        createdAt: true,
        resolvedAt: true,
      },
    });

    const categoryMap = new Map<string, number>();
    let openCount = 0;
    let resolvedCount = 0;
    const resolutionHours: number[] = [];

    for (const c of complaints) {
      categoryMap.set(c.category, (categoryMap.get(c.category) ?? 0) + 1);
      if (c.status === ComplaintStatus.RESOLVED || c.status === ComplaintStatus.CLOSED) {
        resolvedCount++;
        if (c.resolvedAt && c.resolvedAt >= c.createdAt) {
          resolutionHours.push((c.resolvedAt.getTime() - c.createdAt.getTime()) / (1000 * 60 * 60));
        }
      } else {
        openCount++;
      }
    }

    const complaintCategoryDistribution = Array.from(categoryMap.entries()).map(([category, count]) => ({
      category: category.replace(/_/g, ' '),
      count,
    }));

    const avgResolutionHours =
      resolutionHours.length > 0
        ? Math.round((resolutionHours.reduce((a, b) => a + b, 0) / resolutionHours.length) * 10) / 10
        : null;

    // 4. Event Registration Trends
    const events = await prisma.event.findMany({
      where: { status: { in: [EventStatus.APPROVED, EventStatus.COMPLETED] }, startTime: { gte: since } },
      orderBy: { startTime: 'desc' },
      take: 8,
      include: {
        registrations: {
          where: { status: { in: [RegistrationStatus.REGISTERED, RegistrationStatus.ATTENDED, RegistrationStatus.WAITLISTED] } },
          select: { status: true },
        },
      },
    });

    const eventRegistrationTrends = events.map((e) => ({
      title: e.title,
      capacity: e.capacity,
      confirmed: e.registrations.filter(
        (r) => r.status === RegistrationStatus.REGISTERED || r.status === RegistrationStatus.ATTENDED
      ).length,
      waitlisted: e.registrations.filter((r) => r.status === RegistrationStatus.WAITLISTED).length,
    }));

    // 5. Assignment Submission Rates
    const assignments = await prisma.assignment.findMany({
      where: { ...facultyScope, dueDate: { gte: since } },
      orderBy: { dueDate: 'desc' },
      include: {
        course: { select: { code: true, _count: { select: { enrollments: true } } } },
        _count: { select: { submissions: true } },
      },
      take: 10,
    });

    const assignmentSubmissionRates = assignments.map((a) => {
      const enrolled = a.course._count.enrollments;
      const submitted = a._count.submissions;
      return {
        assignment: `${a.course.code}: ${a.title.slice(0, 18)}`,
        submitted,
        enrolled,
        ratePct: enrolled > 0 ? Math.round((submitted / enrolled) * 100) : null,
      };
    });

    // 6. Campus Engagement Metrics (real counts)
    const [totalMessages, totalAnnouncementReads, totalEventCheckIns] = await Promise.all([
      prisma.message.count({ where: { createdAt: { gte: since } } }),
      prisma.announcementRead.count({ where: { readAt: { gte: since } } }),
      prisma.eventCheckIn.count({ where: { checkedInAt: { gte: since } } }),
    ]);

    return sendSuccess(res, {
      isSeededDemoLabel: process.env.DEMO_MODE === 'true',
      windowDays: days,
      departmentStats,
      attendanceTrend,
      complaintSummary: {
        open: openCount,
        resolved: resolvedCount,
        avgResolutionHours,
        byCategory: complaintCategoryDistribution,
      },
      eventRegistrationTrends,
      assignmentSubmissionRates,
      engagement: {
        messagesSent: totalMessages,
        announcementsRead: totalAnnouncementReads,
        eventCheckIns: totalEventCheckIns,
      },
    });
  })
);

analyticsRouter.get(
  '/export/complaints.csv',
  requireRole(Role.ADMIN),
  asyncHandler(async (_req: Request, res: Response) => {
    const complaints = await prisma.complaint.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        student: { select: { fullName: true, email: true } },
        assignedDepartment: { select: { code: true } },
      },
    });

    const rows = [
      ['TicketNumber', 'Title', 'Category', 'Priority', 'Status', 'Department', 'CreatedAt', 'ResolvedAt'].join(','),
    ];
    for (const c of complaints) {
      rows.push(
        [
          csvEscape(c.ticketNumber),
          csvEscape(c.title),
          csvEscape(c.category),
          csvEscape(c.priority),
          csvEscape(c.status),
          csvEscape(c.assignedDepartment?.code || 'Unassigned'),
          csvEscape(c.createdAt.toISOString()),
          csvEscape(c.resolvedAt ? c.resolvedAt.toISOString() : ''),
        ].join(',')
      );
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="campusconnect-complaints-report.csv"');
    return res.send(rows.join('\n'));
  })
);
