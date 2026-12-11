import bcrypt from 'bcrypt';
import { AccountStatus, Prisma, Role } from '@prisma/client';
import { Router, Request, Response } from 'express';
import { prisma } from '../../config/prisma';
import { authenticate, requireRole } from '../../middleware/auth';
import { recordAuditLog } from '../../services/audit.service';
import { AppError, asyncHandler } from '../../utils/AppError';
import { generateOpaqueToken, hashToken } from '../../utils/crypto';
import { parsePagination, sendSuccess } from '../../utils/response';
import {
  courseSchema,
  createUserSchema,
  departmentSchema,
  semesterSchema,
  timetableSlotSchema,
  updateSettingSchema,
  updateUserSchema,
} from './admin.schema';

export const adminRouter = Router();

adminRouter.use(authenticate, requireRole(Role.ADMIN));

// Overview Stats for Admin Dashboard
adminRouter.get(
  '/overview',
  asyncHandler(async (_req: Request, res: Response) => {
    const [
      totalStudents,
      totalFaculty,
      activeUsers,
      departmentsCount,
      upcomingEvents,
      pendingEvents,
      openComplaints,
      resolvedComplaints,
      recentAuditLogs,
      recentActivityComplaints,
    ] = await Promise.all([
      prisma.user.count({ where: { role: Role.STUDENT, status: AccountStatus.ACTIVE } }),
      prisma.user.count({ where: { role: Role.FACULTY, status: AccountStatus.ACTIVE } }),
      prisma.user.count({ where: { status: AccountStatus.ACTIVE } }),
      prisma.department.count(),
      prisma.event.count({ where: { status: 'APPROVED', startTime: { gte: new Date() } } }),
      prisma.event.count({ where: { status: 'PENDING' } }),
      prisma.complaint.count({ where: { status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'ASSIGNED', 'IN_PROGRESS'] } } }),
      prisma.complaint.count({ where: { status: { in: ['RESOLVED', 'CLOSED'] } } }),
      prisma.auditLog.findMany({
        take: 10,
        orderBy: { createdAt: 'desc' },
        include: { actor: { select: { id: true, fullName: true, role: true, email: true } } },
      }),
      prisma.complaint.findMany({
        take: 5,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          ticketNumber: true,
          title: true,
          status: true,
          priority: true,
          createdAt: true,
          dueAt: true,
        },
      }),
    ]);

    return sendSuccess(res, {
      metrics: {
        totalStudents,
        totalFaculty,
        activeUsers,
        departmentsCount,
        upcomingEvents,
        pendingEvents,
        openComplaints,
        resolvedComplaints,
      },
      recentAuditLogs,
      recentComplaints: recentActivityComplaints,
    });
  })
);

// Users CRUD + Search + Pagination
adminRouter.get(
  '/users',
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>, 15);
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const roleFilter = typeof req.query.role === 'string' && req.query.role ? (req.query.role as Role) : undefined;
    const statusFilter =
      typeof req.query.status === 'string' && req.query.status ? (req.query.status as AccountStatus) : undefined;
    const sortBy = req.query.sortBy === 'fullName' ? 'fullName' : 'createdAt';
    const sortDir = req.query.sortDir === 'asc' ? 'asc' : 'desc';

    const where: Prisma.UserWhereInput = {
      ...(roleFilter ? { role: roleFilter } : {}),
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(search
        ? {
            OR: [
              { fullName: { contains: search, mode: 'insensitive' } },
              { email: { contains: search, mode: 'insensitive' } },
              { studentProfile: { rollNumber: { contains: search, mode: 'insensitive' } } },
              { facultyProfile: { employeeId: { contains: search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { [sortBy]: sortDir },
        select: {
          id: true,
          email: true,
          fullName: true,
          role: true,
          status: true,
          phone: true,
          lastLoginAt: true,
          createdAt: true,
          studentProfile: {
            select: {
              id: true,
              rollNumber: true,
              enrollmentYear: true,
              department: { select: { id: true, code: true, name: true } },
              semester: { select: { id: true, code: true, name: true } },
            },
          },
          facultyProfile: {
            select: {
              id: true,
              employeeId: true,
              designation: true,
              department: { select: { id: true, code: true, name: true } },
            },
          },
        },
      }),
      prisma.user.count({ where }),
    ]);

    return sendSuccess(res, { users }, 200, {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    });
  })
);

adminRouter.post(
  '/users',
  asyncHandler(async (req: Request, res: Response) => {
    const body = createUserSchema.parse(req.body);

    if (body.role === Role.STUDENT && (!body.departmentId || !body.semesterId || !body.rollNumber)) {
      throw new AppError(400, 'Student accounts require rollNumber, departmentId, and semesterId', 'MISSING_STUDENT_FIELDS');
    }
    if (body.role === Role.FACULTY && (!body.departmentId || !body.employeeId)) {
      throw new AppError(400, 'Faculty accounts require employeeId and departmentId', 'MISSING_FACULTY_FIELDS');
    }

    const inviteToken = body.password ? null : generateOpaqueToken(24);
    const passwordHash = body.password ? await bcrypt.hash(body.password, 10) : null;

    const created = await prisma.user.create({
      data: {
        email: body.email,
        fullName: body.fullName,
        role: body.role,
        phone: body.phone,
        passwordHash,
        status: body.password ? AccountStatus.ACTIVE : AccountStatus.PENDING,
        inviteTokenHash: inviteToken ? hashToken(inviteToken) : null,
        inviteExpiresAt: inviteToken ? new Date(Date.now() + 72 * 60 * 60 * 1000) : null,
        ...(body.role === Role.STUDENT
          ? {
              studentProfile: {
                create: {
                  rollNumber: body.rollNumber!,
                  departmentId: body.departmentId!,
                  semesterId: body.semesterId!,
                  enrollmentYear: body.enrollmentYear ?? new Date().getFullYear(),
                  hostelBlock: body.hostelBlock,
                },
              },
            }
          : {}),
        ...(body.role === Role.FACULTY
          ? {
              facultyProfile: {
                create: {
                  employeeId: body.employeeId!,
                  departmentId: body.departmentId!,
                  designation: body.designation ?? 'Lecturer',
                  officeRoom: body.officeRoom,
                  specialization: body.specialization,
                },
              },
            }
          : {}),
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        status: true,
        createdAt: true,
      },
    });

    await recordAuditLog({
      actorId: req.user!.id,
      action: 'USER_CREATED',
      entityType: 'User',
      entityId: created.id,
      metadata: { role: created.role, status: created.status },
      ipAddress: req.ip,
    });

    return sendSuccess(
      res,
      {
        user: created,
        ...(inviteToken ? { inviteToken, activationPath: `/activate-account?token=${inviteToken}` } : {}),
      },
      201
    );
  })
);

adminRouter.patch(
  '/users/:id',
  asyncHandler(async (req: Request, res: Response) => {
    const body = updateUserSchema.parse(req.body);
    const existing = await prisma.user.findUnique({
      where: { id: req.params.id },
      include: { studentProfile: true, facultyProfile: true },
    });
    if (!existing) throw new AppError(404, 'User not found', 'NOT_FOUND');

    if (req.params.id === req.user!.id && body.status === AccountStatus.DEACTIVATED) {
      throw new AppError(400, 'Administrators cannot deactivate their own active session here', 'SELF_DEACTIVATE_BLOCKED');
    }

    const updated = await prisma.$transaction(async (tx) => {
      const u = await tx.user.update({
        where: { id: req.params.id },
        data: {
          ...(body.fullName !== undefined ? { fullName: body.fullName } : {}),
          ...(body.role !== undefined ? { role: body.role } : {}),
          ...(body.status !== undefined ? { status: body.status } : {}),
          ...(body.phone !== undefined ? { phone: body.phone } : {}),
        },
        select: { id: true, email: true, fullName: true, role: true, status: true },
      });

      if (body.status === AccountStatus.DEACTIVATED) {
        await tx.refreshSession.updateMany({
          where: { userId: req.params.id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }

      if (existing.studentProfile && (body.departmentId || body.semesterId)) {
        await tx.studentProfile.update({
          where: { userId: req.params.id },
          data: {
            ...(body.departmentId ? { departmentId: body.departmentId } : {}),
            ...(body.semesterId ? { semesterId: body.semesterId } : {}),
          },
        });
      }

      if (existing.facultyProfile && (body.departmentId || body.designation)) {
        await tx.facultyProfile.update({
          where: { userId: req.params.id },
          data: {
            ...(body.departmentId ? { departmentId: body.departmentId } : {}),
            ...(body.designation ? { designation: body.designation } : {}),
          },
        });
      }

      return u;
    });

    await recordAuditLog({
      actorId: req.user!.id,
      action: 'USER_UPDATED',
      entityType: 'User',
      entityId: req.params.id,
      metadata: { role: body.role, status: body.status },
      ipAddress: req.ip,
    });

    return sendSuccess(res, { user: updated });
  })
);

// Departments
adminRouter.get(
  '/departments',
  asyncHandler(async (_req: Request, res: Response) => {
    const departments = await prisma.department.findMany({
      orderBy: { code: 'asc' },
      include: {
        _count: { select: { students: true, faculty: true, courses: true } },
      },
    });
    return sendSuccess(res, { departments });
  })
);

adminRouter.post(
  '/departments',
  asyncHandler(async (req: Request, res: Response) => {
    const body = departmentSchema.parse(req.body);
    const department = await prisma.department.create({ data: body });
    await recordAuditLog({
      actorId: req.user!.id,
      action: 'DEPARTMENT_CREATED',
      entityType: 'Department',
      entityId: department.id,
      ipAddress: req.ip,
    });
    return sendSuccess(res, { department }, 201);
  })
);

adminRouter.patch(
  '/departments/:id',
  asyncHandler(async (req: Request, res: Response) => {
    const body = departmentSchema.partial().parse(req.body);
    const department = await prisma.department.update({
      where: { id: req.params.id },
      data: body,
    });
    return sendSuccess(res, { department });
  })
);

// Semesters
adminRouter.get(
  '/semesters',
  asyncHandler(async (_req: Request, res: Response) => {
    const semesters = await prisma.semester.findMany({ orderBy: { number: 'desc' } });
    return sendSuccess(res, { semesters });
  })
);

adminRouter.post(
  '/semesters',
  asyncHandler(async (req: Request, res: Response) => {
    const body = semesterSchema.parse(req.body);
    const semester = await prisma.semester.create({
      data: {
        ...body,
        startDate: new Date(body.startDate),
        endDate: new Date(body.endDate),
      },
    });
    return sendSuccess(res, { semester }, 201);
  })
);

// Courses, Faculty Assignment & Student Enrollment
adminRouter.get(
  '/courses',
  asyncHandler(async (_req: Request, res: Response) => {
    const courses = await prisma.course.findMany({
      orderBy: { code: 'asc' },
      include: {
        department: { select: { id: true, code: true, name: true } },
        semester: { select: { id: true, code: true, name: true } },
        facultyAssignments: {
          include: { faculty: { include: { user: { select: { id: true, fullName: true, email: true } } } } },
        },
        _count: { select: { enrollments: true } },
      },
    });
    return sendSuccess(res, { courses });
  })
);

adminRouter.post(
  '/courses',
  asyncHandler(async (req: Request, res: Response) => {
    const body = courseSchema.parse(req.body);
    const course = await prisma.course.create({ data: body });
    await recordAuditLog({
      actorId: req.user!.id,
      action: 'COURSE_CREATED',
      entityType: 'Course',
      entityId: course.id,
      ipAddress: req.ip,
    });
    return sendSuccess(res, { course }, 201);
  })
);

adminRouter.post(
  '/courses/:courseId/assign-faculty',
  asyncHandler(async (req: Request, res: Response) => {
    const facultyId = String(req.body.facultyId || '');
    const section = String(req.body.section || 'A');
    if (!facultyId) throw new AppError(400, 'facultyId is required', 'MISSING_FACULTY_ID');

    const assignment = await prisma.facultyAssignment.upsert({
      where: { facultyId_courseId: { facultyId, courseId: req.params.courseId } },
      update: { section },
      create: { facultyId, courseId: req.params.courseId, section },
    });
    return sendSuccess(res, { assignment }, 201);
  })
);

adminRouter.post(
  '/courses/:courseId/enroll',
  asyncHandler(async (req: Request, res: Response) => {
    const studentId = String(req.body.studentId || '');
    if (!studentId) throw new AppError(400, 'studentId is required', 'MISSING_STUDENT_ID');

    const enrollment = await prisma.enrollment.upsert({
      where: { studentId_courseId: { studentId, courseId: req.params.courseId } },
      update: {},
      create: { studentId, courseId: req.params.courseId },
    });
    return sendSuccess(res, { enrollment }, 201);
  })
);

// Timetable Management
adminRouter.get(
  '/timetable',
  asyncHandler(async (_req: Request, res: Response) => {
    const slots = await prisma.timetableSlot.findMany({
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
      include: {
        course: { select: { id: true, code: true, name: true } },
        faculty: { include: { user: { select: { id: true, fullName: true } } } },
      },
    });
    return sendSuccess(res, { slots });
  })
);

adminRouter.post(
  '/timetable',
  asyncHandler(async (req: Request, res: Response) => {
    const body = timetableSlotSchema.parse(req.body);
    const slot = await prisma.timetableSlot.create({ data: body });
    return sendSuccess(res, { slot }, 201);
  })
);

adminRouter.delete(
  '/timetable/:id',
  asyncHandler(async (req: Request, res: Response) => {
    await prisma.timetableSlot.delete({ where: { id: req.params.id } });
    return sendSuccess(res, { message: 'Timetable slot deleted' });
  })
);

// Campus Settings
adminRouter.get(
  '/settings',
  asyncHandler(async (_req: Request, res: Response) => {
    const settings = await prisma.campusSetting.findMany({ orderBy: { key: 'asc' } });
    return sendSuccess(res, { settings });
  })
);

adminRouter.put(
  '/settings',
  asyncHandler(async (req: Request, res: Response) => {
    const body = updateSettingSchema.parse(req.body);
    const setting = await prisma.campusSetting.upsert({
      where: { key: body.key },
      update: { value: body.value, description: body.description },
      create: { key: body.key, value: body.value, description: body.description },
    });
    await recordAuditLog({
      actorId: req.user!.id,
      action: 'SETTING_UPDATED',
      entityType: 'CampusSetting',
      entityId: setting.id,
      metadata: { key: setting.key },
      ipAddress: req.ip,
    });
    return sendSuccess(res, { setting });
  })
);

// Audit Logs
adminRouter.get(
  '/audit-logs',
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>, 25);
    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: { actor: { select: { id: true, fullName: true, email: true, role: true } } },
      }),
      prisma.auditLog.count(),
    ]);

    return sendSuccess(res, { logs }, 200, {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    });
  })
);
