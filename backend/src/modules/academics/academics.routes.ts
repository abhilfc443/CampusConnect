import { AttendanceStatus, NotificationType, Role } from '@prisma/client';
import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { authenticate, requireRole } from '../../middleware/auth';
import { uploadMiddleware } from '../../middleware/upload';
import { AppError, asyncHandler } from '../../utils/AppError';
import { sendSuccess } from '../../utils/response';
import { createBulkNotifications, createNotification } from '../notifications/notifications.service';

export const academicsRouter = Router();

academicsRouter.use(authenticate);

function csvEscape(value: unknown): string {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

async function assertFacultyOwnsCourse(facultyProfileId: string | undefined, courseId: string, role: Role) {
  if (role === Role.ADMIN) return;
  if (!facultyProfileId) {
    throw new AppError(403, 'Faculty profile required', 'FORBIDDEN');
  }
  const assignment = await prisma.facultyAssignment.findUnique({
    where: { facultyId_courseId: { facultyId: facultyProfileId, courseId } },
  });
  if (!assignment) {
    throw new AppError(403, 'You are not assigned to this course', 'FORBIDDEN');
  }
}

// Shared campus metadata (departments & active semesters for dropdowns)
academicsRouter.get(
  '/meta',
  asyncHandler(async (_req: Request, res: Response) => {
    const [departments, semesters] = await Promise.all([
      prisma.department.findMany({ orderBy: { code: 'asc' }, select: { id: true, code: true, name: true } }),
      prisma.semester.findMany({ orderBy: { number: 'desc' }, select: { id: true, code: true, name: true, isActive: true } }),
    ]);
    return sendSuccess(res, { departments, semesters });
  })
);

// Courses visible to current user
academicsRouter.get(
  '/courses',
  asyncHandler(async (req: Request, res: Response) => {
    const user = req.user!;
    if (user.role === Role.STUDENT && user.studentProfileId) {
      const enrollments = await prisma.enrollment.findMany({
        where: { studentId: user.studentProfileId },
        include: {
          course: {
            include: {
              department: { select: { id: true, code: true, name: true } },
              semester: { select: { id: true, code: true, name: true } },
              facultyAssignments: {
                include: { faculty: { include: { user: { select: { id: true, fullName: true, email: true } } } } },
              },
            },
          },
        },
      });
      return sendSuccess(res, { courses: enrollments.map((e) => e.course) });
    }

    if (user.role === Role.FACULTY && user.facultyProfileId) {
      const assignments = await prisma.facultyAssignment.findMany({
        where: { facultyId: user.facultyProfileId },
        include: {
          course: {
            include: {
              department: { select: { id: true, code: true, name: true } },
              semester: { select: { id: true, code: true, name: true } },
              _count: { select: { enrollments: true, assignments: true } },
            },
          },
        },
      });
      return sendSuccess(res, { courses: assignments.map((a) => ({ ...a.course, section: a.section })) });
    }

    const courses = await prisma.course.findMany({
      orderBy: { code: 'asc' },
      include: {
        department: { select: { id: true, code: true, name: true } },
        semester: { select: { id: true, code: true, name: true } },
        _count: { select: { enrollments: true, assignments: true } },
      },
    });
    return sendSuccess(res, { courses });
  })
);

// Course students list (Faculty assigned or Admin)
academicsRouter.get(
  '/courses/:courseId/students',
  requireRole(Role.FACULTY, Role.ADMIN),
  asyncHandler(async (req: Request, res: Response) => {
    await assertFacultyOwnsCourse(req.user!.facultyProfileId, req.params.courseId, req.user!.role);

    const enrollments = await prisma.enrollment.findMany({
      where: { courseId: req.params.courseId },
      include: {
        student: {
          include: {
            user: { select: { id: true, fullName: true, email: true, status: true } },
            department: { select: { code: true, name: true } },
          },
        },
      },
      orderBy: { student: { rollNumber: 'asc' } },
    });

    return sendSuccess(res, {
      students: enrollments.map((e) => ({
        studentProfileId: e.student.id,
        userId: e.student.user.id,
        fullName: e.student.user.fullName,
        email: e.student.user.email,
        rollNumber: e.student.rollNumber,
        department: e.student.department,
      })),
    });
  })
);

// Timetable for current user
academicsRouter.get(
  '/timetable',
  asyncHandler(async (req: Request, res: Response) => {
    const user = req.user!;
    let slots;

    if (user.role === Role.STUDENT && user.studentProfileId) {
      const enrolled = await prisma.enrollment.findMany({
        where: { studentId: user.studentProfileId },
        select: { courseId: true },
      });
      slots = await prisma.timetableSlot.findMany({
        where: { courseId: { in: enrolled.map((e) => e.courseId) } },
        orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
        include: {
          course: { select: { id: true, code: true, name: true } },
          faculty: { include: { user: { select: { id: true, fullName: true } } } },
        },
      });
    } else if (user.role === Role.FACULTY && user.facultyProfileId) {
      slots = await prisma.timetableSlot.findMany({
        where: { facultyId: user.facultyProfileId },
        orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
        include: {
          course: { select: { id: true, code: true, name: true } },
          faculty: { include: { user: { select: { id: true, fullName: true } } } },
        },
      });
    } else {
      slots = await prisma.timetableSlot.findMany({
        orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
        include: {
          course: { select: { id: true, code: true, name: true } },
          faculty: { include: { user: { select: { id: true, fullName: true } } } },
        },
      });
    }

    return sendSuccess(res, { slots });
  })
);

// Attendance Overview (Student sees own subject-wise attendance; Faculty sees course sessions)
academicsRouter.get(
  '/attendance',
  asyncHandler(async (req: Request, res: Response) => {
    const user = req.user!;

    if (user.role === Role.STUDENT && user.studentProfileId) {
      const enrollments = await prisma.enrollment.findMany({
        where: { studentId: user.studentProfileId },
        include: { course: true },
      });

      const records = await prisma.attendanceRecord.findMany({
        where: { studentId: user.studentProfileId },
        include: {
          session: { select: { id: true, courseId: true, date: true, topic: true } },
        },
        orderBy: { session: { date: 'desc' } },
      });

      const subjectSummary = enrollments.map(({ course }) => {
        const courseRecords = records.filter((r) => r.session.courseId === course.id);
        const total = courseRecords.length;
        const attended = courseRecords.filter(
          (r) => r.status === AttendanceStatus.PRESENT || r.status === AttendanceStatus.LATE || r.status === AttendanceStatus.EXCUSED
        ).length;
        const percentage = total > 0 ? Math.round((attended / total) * 1000) / 10 : null;
        return {
          courseId: course.id,
          courseCode: course.code,
          courseName: course.name,
          totalSessions: total,
          attendedSessions: attended,
          percentage,
          records: courseRecords.map((r) => ({
            id: r.id,
            date: r.session.date,
            topic: r.session.topic,
            status: r.status,
            remarks: r.remarks,
          })),
        };
      });

      const overallTotal = subjectSummary.reduce((acc, s) => acc + s.totalSessions, 0);
      const overallAttended = subjectSummary.reduce((acc, s) => acc + s.attendedSessions, 0);
      const overallPercentage = overallTotal > 0 ? Math.round((overallAttended / overallTotal) * 1000) / 10 : null;

      return sendSuccess(res, { overallPercentage, subjects: subjectSummary });
    }

    // Faculty or Admin: list sessions for specified course or assigned courses
    const courseId = typeof req.query.courseId === 'string' ? req.query.courseId : undefined;
    if (courseId) {
      await assertFacultyOwnsCourse(user.facultyProfileId, courseId, user.role);
    }

    const sessions = await prisma.attendanceSession.findMany({
      where: {
        ...(courseId ? { courseId } : {}),
        ...(user.role === Role.FACULTY && user.facultyProfileId ? { facultyId: user.facultyProfileId } : {}),
      },
      orderBy: { date: 'desc' },
      take: 30,
      include: {
        course: { select: { id: true, code: true, name: true } },
        records: {
          include: {
            student: { include: { user: { select: { fullName: true } } } },
          },
        },
      },
    });

    return sendSuccess(res, { sessions });
  })
);

const recordAttendanceSchema = z.object({
  courseId: z.string().min(1),
  date: z.string().optional(),
  topic: z.string().trim().max(200).optional(),
  records: z
    .array(
      z.object({
        studentId: z.string().min(1),
        status: z.nativeEnum(AttendanceStatus),
        remarks: z.string().trim().max(200).optional(),
      })
    )
    .min(1),
});

academicsRouter.post(
  '/attendance/sessions',
  requireRole(Role.FACULTY, Role.ADMIN),
  asyncHandler(async (req: Request, res: Response) => {
    const body = recordAttendanceSchema.parse(req.body);
    await assertFacultyOwnsCourse(req.user!.facultyProfileId, body.courseId, req.user!.role);

    let facultyId = req.user!.facultyProfileId;
    if (!facultyId) {
      const fallbackAssign = await prisma.facultyAssignment.findFirst({ where: { courseId: body.courseId } });
      if (!fallbackAssign) {
        throw new AppError(400, 'No faculty assigned to this course yet', 'NO_FACULTY_ASSIGNED');
      }
      facultyId = fallbackAssign.facultyId;
    }

    const enrolled = await prisma.enrollment.findMany({
      where: { courseId: body.courseId },
      select: { studentId: true },
    });
    const enrolledSet = new Set(enrolled.map((e) => e.studentId));
    for (const rec of body.records) {
      if (!enrolledSet.has(rec.studentId)) {
        throw new AppError(400, `Student ${rec.studentId} is not enrolled in this course`, 'NOT_ENROLLED');
      }
    }

    const session = await prisma.attendanceSession.create({
      data: {
        courseId: body.courseId,
        facultyId,
        date: body.date ? new Date(body.date) : new Date(),
        topic: body.topic,
        records: {
          create: body.records.map((r) => ({
            studentId: r.studentId,
            status: r.status,
            remarks: r.remarks,
          })),
        },
      },
      include: {
        course: { select: { code: true, name: true } },
        records: true,
      },
    });

    return sendSuccess(res, { session }, 201);
  })
);

academicsRouter.get(
  '/attendance/export/:courseId',
  requireRole(Role.FACULTY, Role.ADMIN),
  asyncHandler(async (req: Request, res: Response) => {
    await assertFacultyOwnsCourse(req.user!.facultyProfileId, req.params.courseId, req.user!.role);

    const course = await prisma.course.findUniqueOrThrow({ where: { id: req.params.courseId } });
    const sessions = await prisma.attendanceSession.findMany({
      where: { courseId: course.id },
      orderBy: { date: 'asc' },
      include: {
        records: {
          include: { student: { include: { user: { select: { fullName: true } } } } },
        },
      },
    });

    const rows = [['CourseCode', 'SessionDate', 'Topic', 'RollNumber', 'StudentName', 'Status', 'Remarks'].join(',')];
    for (const sess of sessions) {
      for (const rec of sess.records) {
        rows.push(
          [
            csvEscape(course.code),
            csvEscape(sess.date.toISOString().slice(0, 10)),
            csvEscape(sess.topic || ''),
            csvEscape(rec.student.rollNumber),
            csvEscape(rec.student.user.fullName),
            csvEscape(rec.status),
            csvEscape(rec.remarks || ''),
          ].join(',')
        );
      }
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${course.code}-attendance.csv"`);
    return res.send(rows.join('\n'));
  })
);

// Assignments & Submissions
academicsRouter.get(
  '/assignments',
  asyncHandler(async (req: Request, res: Response) => {
    const user = req.user!;

    if (user.role === Role.STUDENT && user.studentProfileId) {
      const enrolled = await prisma.enrollment.findMany({
        where: { studentId: user.studentProfileId },
        select: { courseId: true },
      });
      const assignments = await prisma.assignment.findMany({
        where: { courseId: { in: enrolled.map((e) => e.courseId) } },
        orderBy: { dueDate: 'asc' },
        include: {
          course: { select: { id: true, code: true, name: true } },
          submissions: {
            where: { studentId: user.studentProfileId },
          },
        },
      });
      return sendSuccess(res, { assignments });
    }

    const courseId = typeof req.query.courseId === 'string' ? req.query.courseId : undefined;
    const assignments = await prisma.assignment.findMany({
      where: {
        ...(courseId ? { courseId } : {}),
        ...(user.role === Role.FACULTY && user.facultyProfileId ? { facultyId: user.facultyProfileId } : {}),
      },
      orderBy: { dueDate: 'asc' },
      include: {
        course: { select: { id: true, code: true, name: true } },
        submissions: {
          include: {
            student: { include: { user: { select: { id: true, fullName: true } } } },
          },
        },
      },
    });
    return sendSuccess(res, { assignments });
  })
);

const createAssignmentSchema = z.object({
  courseId: z.string().min(1),
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().min(5).max(3000),
  dueDate: z.string().datetime(),
  maxMarks: z.coerce.number().int().min(1).max(1000).default(100),
});

academicsRouter.post(
  '/assignments',
  requireRole(Role.FACULTY, Role.ADMIN),
  asyncHandler(async (req: Request, res: Response) => {
    const body = createAssignmentSchema.parse(req.body);
    await assertFacultyOwnsCourse(req.user!.facultyProfileId, body.courseId, req.user!.role);

    let facultyId = req.user!.facultyProfileId;
    if (!facultyId) {
      const fallbackAssign = await prisma.facultyAssignment.findFirst({ where: { courseId: body.courseId } });
      if (!fallbackAssign) throw new AppError(400, 'No faculty assigned to this course', 'NO_FACULTY_ASSIGNED');
      facultyId = fallbackAssign.facultyId;
    }

    const assignment = await prisma.assignment.create({
      data: {
        courseId: body.courseId,
        facultyId,
        title: body.title,
        description: body.description,
        dueDate: new Date(body.dueDate),
        maxMarks: body.maxMarks,
      },
      include: { course: { select: { code: true, name: true } } },
    });

    // Notify enrolled students
    const enrollments = await prisma.enrollment.findMany({
      where: { courseId: body.courseId },
      include: { student: { select: { userId: true } } },
    });
    await createBulkNotifications(
      enrollments.map((e) => e.student.userId),
      {
        type: NotificationType.ASSIGNMENT,
        title: `New Assignment: ${assignment.course.code}`,
        body: `${assignment.title} is due on ${assignment.dueDate.toLocaleDateString()}.`,
        link: '/academics',
      }
    );

    return sendSuccess(res, { assignment }, 201);
  })
);

academicsRouter.post(
  '/assignments/:assignmentId/submit',
  requireRole(Role.STUDENT),
  uploadMiddleware.single('file'),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user!.studentProfileId) {
      throw new AppError(403, 'Student profile required', 'FORBIDDEN');
    }
    const content = typeof req.body.content === 'string' ? req.body.content.trim() : '';
    if (!content && !req.file) {
      throw new AppError(400, 'Submission text or file attachment is required', 'EMPTY_SUBMISSION');
    }

    const assignment = await prisma.assignment.findUnique({ where: { id: req.params.assignmentId } });
    if (!assignment) throw new AppError(404, 'Assignment not found', 'NOT_FOUND');

    const enrollment = await prisma.enrollment.findUnique({
      where: {
        studentId_courseId: { studentId: req.user!.studentProfileId, courseId: assignment.courseId },
      },
    });
    if (!enrollment) {
      throw new AppError(403, 'You are not enrolled in this course', 'FORBIDDEN');
    }

    const attachmentUrl = req.file ? `/api/v1/files/${req.file.filename}` : undefined;
    const submission = await prisma.submission.upsert({
      where: {
        assignmentId_studentId: {
          assignmentId: assignment.id,
          studentId: req.user!.studentProfileId,
        },
      },
      update: {
        content: content || 'File submitted',
        ...(attachmentUrl ? { attachmentUrl, fileName: req.file?.originalname } : {}),
        submittedAt: new Date(),
      },
      create: {
        assignmentId: assignment.id,
        studentId: req.user!.studentProfileId,
        content: content || 'File submitted',
        attachmentUrl,
        fileName: req.file?.originalname,
      },
    });

    return sendSuccess(res, { submission }, 201);
  })
);

const gradeSchema = z.object({
  marks: z.coerce.number().min(0),
  feedback: z.string().trim().max(2000).optional(),
});

academicsRouter.patch(
  '/submissions/:submissionId/grade',
  requireRole(Role.FACULTY, Role.ADMIN),
  asyncHandler(async (req: Request, res: Response) => {
    const body = gradeSchema.parse(req.body);
    const submission = await prisma.submission.findUnique({
      where: { id: req.params.submissionId },
      include: { assignment: true, student: true },
    });
    if (!submission) throw new AppError(404, 'Submission not found', 'NOT_FOUND');

    await assertFacultyOwnsCourse(req.user!.facultyProfileId, submission.assignment.courseId, req.user!.role);

    if (body.marks > submission.assignment.maxMarks) {
      throw new AppError(400, `Marks cannot exceed maxMarks (${submission.assignment.maxMarks})`, 'INVALID_MARKS');
    }

    const graded = await prisma.submission.update({
      where: { id: submission.id },
      data: {
        marks: body.marks,
        feedback: body.feedback,
        gradedAt: new Date(),
        gradedById: req.user!.facultyProfileId ?? null,
      },
    });

    await createNotification({
      userId: submission.student.userId,
      type: NotificationType.ASSIGNMENT,
      title: `Assignment Graded: ${submission.assignment.title}`,
      body: `Score: ${body.marks}/${submission.assignment.maxMarks}`,
      link: '/academics',
    });

    return sendSuccess(res, { submission: graded });
  })
);

// Academic Resources
academicsRouter.get(
  '/resources',
  asyncHandler(async (req: Request, res: Response) => {
    const user = req.user!;
    let courseIds: string[] | undefined;

    if (user.role === Role.STUDENT && user.studentProfileId) {
      const enrolled = await prisma.enrollment.findMany({
        where: { studentId: user.studentProfileId },
        select: { courseId: true },
      });
      courseIds = enrolled.map((e) => e.courseId);
    } else if (user.role === Role.FACULTY && user.facultyProfileId) {
      const assigned = await prisma.facultyAssignment.findMany({
        where: { facultyId: user.facultyProfileId },
        select: { courseId: true },
      });
      courseIds = assigned.map((a) => a.courseId);
    }

    const resources = await prisma.academicResource.findMany({
      where: courseIds ? { courseId: { in: courseIds } } : undefined,
      orderBy: { createdAt: 'desc' },
      include: {
        course: { select: { id: true, code: true, name: true } },
        uploadedBy: { include: { user: { select: { fullName: true } } } },
      },
    });
    return sendSuccess(res, { resources });
  })
);

academicsRouter.post(
  '/resources',
  requireRole(Role.FACULTY, Role.ADMIN),
  uploadMiddleware.single('file'),
  asyncHandler(async (req: Request, res: Response) => {
    const schema = z.object({
      courseId: z.string().min(1),
      title: z.string().trim().min(2).max(160),
      description: z.string().trim().max(500).optional(),
      category: z.string().trim().max(60).default('Lecture Notes'),
    });
    const body = schema.parse(req.body);
    await assertFacultyOwnsCourse(req.user!.facultyProfileId, body.courseId, req.user!.role);

    let facultyId = req.user!.facultyProfileId;
    if (!facultyId) {
      const fallbackAssign = await prisma.facultyAssignment.findFirst({ where: { courseId: body.courseId } });
      if (!fallbackAssign) throw new AppError(400, 'No faculty assigned to this course', 'NO_FACULTY_ASSIGNED');
      facultyId = fallbackAssign.facultyId;
    }

    const fileUrl = req.file ? `/api/v1/files/${req.file.filename}` : `/api/v1/academics/resources/note-${Date.now()}`;
    const resource = await prisma.academicResource.create({
      data: {
        courseId: body.courseId,
        uploadedById: facultyId,
        title: body.title,
        description: body.description,
        category: body.category,
        fileUrl,
        fileName: req.file?.originalname || `${body.title.replace(/\s+/g, '-')}.txt`,
        fileSize: req.file?.size || 0,
        mimeType: req.file?.mimetype || 'text/plain',
      },
      include: { course: { select: { id: true, code: true, name: true } } },
    });

    return sendSuccess(res, { resource }, 201);
  })
);
