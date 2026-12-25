import { ComplaintCategory, ComplaintPriority, ComplaintStatus, NotificationType, Prisma, Role } from '@prisma/client';
import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { env } from '../../config/env';
import { prisma } from '../../config/prisma';
import { authenticate, requireRole } from '../../middleware/auth';
import { uploadMiddleware } from '../../middleware/upload';
import { recordAuditLog } from '../../services/audit.service';
import { AppError, asyncHandler } from '../../utils/AppError';
import { parsePagination, sendSuccess } from '../../utils/response';
import { createBulkNotifications, createNotification } from '../notifications/notifications.service';

export const complaintsRouter = Router();

complaintsRouter.use(authenticate);

export const ALLOWED_COMPLAINT_TRANSITIONS: Record<ComplaintStatus, ComplaintStatus[]> = {
  SUBMITTED: [ComplaintStatus.UNDER_REVIEW, ComplaintStatus.ASSIGNED, ComplaintStatus.RESOLVED],
  UNDER_REVIEW: [ComplaintStatus.ASSIGNED, ComplaintStatus.IN_PROGRESS, ComplaintStatus.RESOLVED],
  ASSIGNED: [ComplaintStatus.IN_PROGRESS, ComplaintStatus.RESOLVED],
  IN_PROGRESS: [ComplaintStatus.RESOLVED],
  RESOLVED: [ComplaintStatus.CLOSED, ComplaintStatus.IN_PROGRESS],
  CLOSED: [ComplaintStatus.IN_PROGRESS],
};

export function heuristicCategorizeComplaint(title: string, description: string): {
  category: ComplaintCategory;
  priority: ComplaintPriority;
  note: string;
} {
  const text = `${title} ${description}`.toLowerCase();

  let category: ComplaintCategory = ComplaintCategory.OTHER;
  if (/(wifi|wi-fi|internet|network|server|portal|login|laptop|projector|printer|it\b)/.test(text)) {
    category = ComplaintCategory.IT_SERVICES;
  } else if (/(hostel|dorm|room|mess|water cooler|curfew|warden|bed|laundry)/.test(text)) {
    category = ComplaintCategory.HOSTEL;
  } else if (/(bus|shuttle|transport|parking|route|driver|commute)/.test(text)) {
    category = ComplaintCategory.TRANSPORT;
  } else if (/(clean|trash|garbage|washroom|restroom|sanitation|hygiene|dust)/.test(text)) {
    category = ComplaintCategory.CLEANLINESS;
  } else if (/(exam|grade|marks|attendance|syllabus|faculty|course|lab|timetable|assignment)/.test(text)) {
    category = ComplaintCategory.ACADEMICS;
  } else if (/(fee|certificate|id card|scholarship|transcript|admin|office|bonafide)/.test(text)) {
    category = ComplaintCategory.ADMINISTRATIVE;
  } else if (/(ac|air condition|light|fan|desk|chair|elevator|lift|building|roof|leak|plumbing|power)/.test(text)) {
    category = ComplaintCategory.INFRASTRUCTURE;
  }

  let priority: ComplaintPriority = ComplaintPriority.MEDIUM;
  if (/(urgent|emergency|fire|spark|flood|outage|broken lock|safety|critical|down completely)/.test(text)) {
    priority = ComplaintPriority.CRITICAL;
  } else if (/(intermittent|drops|blocked|exam|deadline|no water|no power|cannot access|major)/.test(text)) {
    priority = ComplaintPriority.HIGH;
  } else if (/(suggestion|minor|cosmetic|request|small)/.test(text)) {
    priority = ComplaintPriority.LOW;
  }

  return {
    category,
    priority,
    note: 'AI-assisted heuristic suggestion (rule-based fallback); staff retain final control.',
  };
}

export async function suggestComplaintClassification(title: string, description: string): Promise<{
  category: ComplaintCategory;
  priority: ComplaintPriority;
  note: string;
  source: 'gemini' | 'heuristic';
}> {
  if (!env.GEMINI_API_KEY) {
    return { ...heuristicCategorizeComplaint(title, description), source: 'heuristic' };
  }

  try {
    const prompt = `Classify this campus grievance ticket. Respond ONLY with JSON: {"category":"INFRASTRUCTURE|HOSTEL|ACADEMICS|TRANSPORT|IT_SERVICES|CLEANLINESS|ADMINISTRATIVE|OTHER","priority":"LOW|MEDIUM|HIGH|CRITICAL","reason":"short 1 sentence"}.
Title: ${title.slice(0, 200)}
Description: ${description.slice(0, 1000)}`;

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${env.GEMINI_MODEL}:generateContent?key=${env.GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.1 },
        }),
      }
    );

    if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) throw new Error('Empty Gemini response');

    const parsed = JSON.parse(rawText) as { category?: string; priority?: string; reason?: string };
    const cat = Object.values(ComplaintCategory).includes(parsed.category as ComplaintCategory)
      ? (parsed.category as ComplaintCategory)
      : ComplaintCategory.OTHER;
    const pri = Object.values(ComplaintPriority).includes(parsed.priority as ComplaintPriority)
      ? (parsed.priority as ComplaintPriority)
      : ComplaintPriority.MEDIUM;

    return {
      category: cat,
      priority: pri,
      note: `Gemini AI suggestion: ${parsed.reason || 'Classified from ticket description.'}`,
      source: 'gemini',
    };
  } catch {
    return { ...heuristicCategorizeComplaint(title, description), source: 'heuristic' };
  }
}

function slaHoursForPriority(priority: ComplaintPriority): number {
  switch (priority) {
    case ComplaintPriority.CRITICAL:
      return 24;
    case ComplaintPriority.HIGH:
      return 48;
    case ComplaintPriority.MEDIUM:
      return 72;
    case ComplaintPriority.LOW:
      return 96;
  }
}

async function assertCanAccessComplaint(user: Express.Request['user'], complaintId: string) {
  const complaint = await prisma.complaint.findUnique({
    where: { id: complaintId },
    include: {
      student: { select: { id: true, fullName: true, email: true } },
      assignedDepartment: { select: { id: true, code: true, name: true } },
      assignedTo: { select: { id: true, fullName: true, email: true, role: true } },
      statusHistory: {
        orderBy: { createdAt: 'asc' },
        include: { changedBy: { select: { id: true, fullName: true, role: true } } },
      },
      comments: {
        orderBy: { createdAt: 'asc' },
        include: { author: { select: { id: true, fullName: true, role: true } } },
      },
    },
  });

  if (!complaint) throw new AppError(404, 'Complaint not found', 'NOT_FOUND');

  if (user!.role === Role.ADMIN) return complaint;
  if (complaint.studentId === user!.id) {
    // Strip internal staff-only notes from student view
    return {
      ...complaint,
      comments: complaint.comments.filter((c) => !c.isInternal),
    };
  }
  if (
    user!.role === Role.FACULTY &&
    (complaint.assignedToId === user!.id ||
      (user!.departmentId && complaint.assignedDepartmentId === user!.departmentId))
  ) {
    return complaint;
  }

  throw new AppError(403, 'You do not have permission to access this complaint', 'FORBIDDEN');
}

// Suggest category & priority before submitting
complaintsRouter.post(
  '/suggest',
  asyncHandler(async (req: Request, res: Response) => {
    const schema = z.object({
      title: z.string().trim().min(3).max(200),
      description: z.string().trim().min(5).max(3000),
    });
    const body = schema.parse(req.body);
    const suggestion = await suggestComplaintClassification(body.title, body.description);
    return sendSuccess(res, { suggestion });
  })
);

complaintsRouter.get(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const user = req.user!;
    const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>, 20);
    const status = typeof req.query.status === 'string' && req.query.status ? (req.query.status as ComplaintStatus) : undefined;
    const category =
      typeof req.query.category === 'string' && req.query.category ? (req.query.category as ComplaintCategory) : undefined;
    const priority =
      typeof req.query.priority === 'string' && req.query.priority ? (req.query.priority as ComplaintPriority) : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const accessFilter: Prisma.ComplaintWhereInput =
      user.role === Role.ADMIN
        ? {}
        : user.role === Role.FACULTY
        ? {
            OR: [
              { studentId: user.id },
              { assignedToId: user.id },
              ...(user.departmentId ? [{ assignedDepartmentId: user.departmentId }] : []),
            ],
          }
        : { studentId: user.id };

    const where: Prisma.ComplaintWhereInput = {
      ...accessFilter,
      ...(status ? { status } : req.query.active === 'true'
        ? { status: { notIn: [ComplaintStatus.RESOLVED, ComplaintStatus.CLOSED] } }
        : {}),
      ...(category ? { category } : {}),
      ...(priority ? { priority } : {}),
      ...(search
        ? {
            AND: [{ OR: [
              { ticketNumber: { contains: search, mode: 'insensitive' } },
              { title: { contains: search, mode: 'insensitive' } },
              { description: { contains: search, mode: 'insensitive' } },
            ] }],
          }
        : {}),
    };

    const [complaints, total] = await Promise.all([
      prisma.complaint.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          student: { select: { id: true, fullName: true, email: true } },
          assignedDepartment: { select: { id: true, code: true, name: true } },
          assignedTo: { select: { id: true, fullName: true } },
        },
      }),
      prisma.complaint.count({ where }),
    ]);

    const now = Date.now();
    const enriched = complaints.map((c) => ({
      ...c,
      isOverdue:
        Boolean(c.dueAt && c.dueAt.getTime() < now) &&
        c.status !== ComplaintStatus.RESOLVED &&
        c.status !== ComplaintStatus.CLOSED,
    }));

    return sendSuccess(res, { complaints: enriched }, 200, {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    });
  })
);

complaintsRouter.get(
  '/:id',
  asyncHandler(async (req: Request, res: Response) => {
    const complaint = await assertCanAccessComplaint(req.user, req.params.id);
    const isOverdue =
      Boolean(complaint.dueAt && complaint.dueAt.getTime() < Date.now()) &&
      complaint.status !== ComplaintStatus.RESOLVED &&
      complaint.status !== ComplaintStatus.CLOSED;
    return sendSuccess(res, { complaint: { ...complaint, isOverdue } });
  })
);

complaintsRouter.post(
  '/',
  uploadMiddleware.array('attachments', 3),
  asyncHandler(async (req: Request, res: Response) => {
    const schema = z.object({
      title: z.string().trim().min(4).max(200),
      description: z.string().trim().min(10).max(4000),
      category: z.nativeEnum(ComplaintCategory).optional(),
      priority: z.nativeEnum(ComplaintPriority).optional(),
    });
    const body = schema.parse(req.body);

    const suggestion = await suggestComplaintClassification(body.title, body.description);
    const finalCategory = body.category ?? suggestion.category;
    const finalPriority = body.priority ?? suggestion.priority;

    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    const attachmentUrls = files.map((f) => `/api/v1/files/${f.filename}`);
    const ticketNumber = `CC-CMP-${Math.floor(1000 + Math.random() * 9000)}-${Date.now().toString().slice(-3)}`;
    const dueAt = new Date(Date.now() + slaHoursForPriority(finalPriority) * 60 * 60 * 1000);

    const complaint = await prisma.complaint.create({
      data: {
        ticketNumber,
        title: body.title,
        description: body.description,
        category: finalCategory,
        priority: finalPriority,
        aiSuggestedCategory: suggestion.category,
        aiSuggestedPriority: suggestion.priority,
        aiConfidenceNote: suggestion.note,
        status: ComplaintStatus.SUBMITTED,
        studentId: req.user!.id,
        attachmentUrls,
        dueAt,
        statusHistory: {
          create: {
            fromStatus: null,
            toStatus: ComplaintStatus.SUBMITTED,
            changedById: req.user!.id,
            note: 'Complaint submitted',
          },
        },
      },
      include: {
        student: { select: { id: true, fullName: true } },
      },
    });

    const admins = await prisma.user.findMany({ where: { role: Role.ADMIN, status: 'ACTIVE' }, select: { id: true } });
    await createBulkNotifications(
      admins.map((a) => a.id),
      {
        type: NotificationType.COMPLAINT,
        title: `New Complaint ${complaint.ticketNumber}`,
        body: `${complaint.title} (${complaint.priority})`,
        link: `/complaints/${complaint.id}`,
      }
    );

    return sendSuccess(res, { complaint }, 201);
  })
);

complaintsRouter.patch(
  '/:id/assign',
  requireRole(Role.ADMIN),
  asyncHandler(async (req: Request, res: Response) => {
    const schema = z.object({
      assignedDepartmentId: z.string().nullable().optional(),
      assignedToId: z.string().nullable().optional(),
      priority: z.nativeEnum(ComplaintPriority).optional(),
      note: z.string().trim().max(300).optional(),
    });
    const body = schema.parse(req.body);

    const existing = await prisma.complaint.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError(404, 'Complaint not found', 'NOT_FOUND');

    const nextStatus =
      existing.status === ComplaintStatus.SUBMITTED || existing.status === ComplaintStatus.UNDER_REVIEW
        ? ComplaintStatus.ASSIGNED
        : existing.status;

    const updated = await prisma.$transaction(async (tx) => {
      const c = await tx.complaint.update({
        where: { id: existing.id },
        data: {
          ...(body.assignedDepartmentId !== undefined ? { assignedDepartmentId: body.assignedDepartmentId } : {}),
          ...(body.assignedToId !== undefined ? { assignedToId: body.assignedToId } : {}),
          ...(body.priority !== undefined
            ? {
                priority: body.priority,
                dueAt: new Date(existing.createdAt.getTime() + slaHoursForPriority(body.priority) * 60 * 60 * 1000),
              }
            : {}),
          status: nextStatus,
        },
        include: {
          assignedDepartment: { select: { id: true, code: true, name: true } },
          assignedTo: { select: { id: true, fullName: true } },
        },
      });

      if (nextStatus !== existing.status) {
        await tx.complaintStatusHistory.create({
          data: {
            complaintId: existing.id,
            fromStatus: existing.status,
            toStatus: nextStatus,
            changedById: req.user!.id,
            note: body.note ?? 'Assigned to responsible department/staff',
          },
        });
      }

      return c;
    });

    await createNotification({
      userId: existing.studentId,
      type: NotificationType.COMPLAINT,
      title: `Ticket ${existing.ticketNumber} Assigned`,
      body: `Your complaint has been assigned for resolution.`,
      link: `/complaints/${existing.id}`,
    });

    if (body.assignedToId) {
      await createNotification({
        userId: body.assignedToId,
        type: NotificationType.COMPLAINT,
        title: `Assigned Ticket ${existing.ticketNumber}`,
        body: existing.title,
        link: `/complaints/${existing.id}`,
      });
    }

    await recordAuditLog({
      actorId: req.user!.id,
      action: 'COMPLAINT_ASSIGNED',
      entityType: 'Complaint',
      entityId: existing.id,
      ipAddress: req.ip,
    });

    return sendSuccess(res, { complaint: updated });
  })
);

complaintsRouter.patch(
  '/:id/status',
  asyncHandler(async (req: Request, res: Response) => {
    const schema = z.object({
      status: z.nativeEnum(ComplaintStatus),
      note: z.string().trim().max(500).optional(),
    });
    const body = schema.parse(req.body);
    const existing = await prisma.complaint.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError(404, 'Complaint not found', 'NOT_FOUND');

    const user = req.user!;
    const isStaff =
      user.role === Role.ADMIN ||
      (user.role === Role.FACULTY &&
        (existing.assignedToId === user.id ||
          (user.departmentId && existing.assignedDepartmentId === user.departmentId)));

    // Students may only reopen their own resolved/closed complaint
    const isStudentReopen =
      existing.studentId === user.id &&
      (existing.status === ComplaintStatus.RESOLVED || existing.status === ComplaintStatus.CLOSED) &&
      body.status === ComplaintStatus.IN_PROGRESS;

    if (!isStaff && !isStudentReopen) {
      throw new AppError(403, 'Not authorized to change this complaint status', 'FORBIDDEN');
    }

    const allowedNext = ALLOWED_COMPLAINT_TRANSITIONS[existing.status] ?? [];
    if (!allowedNext.includes(body.status)) {
      throw new AppError(
        400,
        `Invalid status transition from ${existing.status} to ${body.status}`,
        'INVALID_STATUS_TRANSITION'
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      const c = await tx.complaint.update({
        where: { id: existing.id },
        data: {
          status: body.status,
          ...(body.status === ComplaintStatus.RESOLVED ? { resolvedAt: new Date() } : {}),
          ...(body.status === ComplaintStatus.CLOSED ? { closedAt: new Date() } : {}),
        },
      });

      await tx.complaintStatusHistory.create({
        data: {
          complaintId: existing.id,
          fromStatus: existing.status,
          toStatus: body.status,
          changedById: user.id,
          note: body.note ?? `Status changed to ${body.status}`,
        },
      });

      return c;
    });

    if (existing.studentId !== user.id) {
      await createNotification({
        userId: existing.studentId,
        type: NotificationType.COMPLAINT,
        title: `Ticket ${existing.ticketNumber} Updated`,
        body: `Status changed to ${body.status.replace(/_/g, ' ')}.`,
        link: `/complaints/${existing.id}`,
      });
    }

    return sendSuccess(res, { complaint: updated });
  })
);

complaintsRouter.post(
  '/:id/comments',
  asyncHandler(async (req: Request, res: Response) => {
    const schema = z.object({
      body: z.string().trim().min(1).max(2000),
      isInternal: z.boolean().optional().default(false),
    });
    const payload = schema.parse(req.body);
    const complaint = await assertCanAccessComplaint(req.user, req.params.id);

    const isInternal = req.user!.role !== Role.STUDENT ? payload.isInternal : false;
    const comment = await prisma.complaintComment.create({
      data: {
        complaintId: complaint.id,
        authorId: req.user!.id,
        body: payload.body,
        isInternal,
      },
      include: { author: { select: { id: true, fullName: true, role: true } } },
    });

    if (!isInternal && complaint.studentId !== req.user!.id) {
      await createNotification({
        userId: complaint.studentId,
        type: NotificationType.COMPLAINT,
        title: `New Reply on ${complaint.ticketNumber}`,
        body: payload.body.slice(0, 120),
        link: `/complaints/${complaint.id}`,
      });
    }

    return sendSuccess(res, { comment }, 201);
  })
);

complaintsRouter.post(
  '/:id/feedback',
  asyncHandler(async (req: Request, res: Response) => {
    const schema = z.object({
      rating: z.coerce.number().int().min(1).max(5),
      feedback: z.string().trim().max(1000).optional(),
    });
    const body = schema.parse(req.body);

    const existing = await prisma.complaint.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError(404, 'Complaint not found', 'NOT_FOUND');
    if (existing.studentId !== req.user!.id) {
      throw new AppError(403, 'Only the submitting student can rate resolution', 'FORBIDDEN');
    }
    if (existing.status !== ComplaintStatus.RESOLVED && existing.status !== ComplaintStatus.CLOSED) {
      throw new AppError(400, 'Feedback can only be provided for resolved or closed tickets', 'NOT_RESOLVED');
    }

    const updated = await prisma.complaint.update({
      where: { id: existing.id },
      data: {
        satisfactionRating: body.rating,
        satisfactionFeedback: body.feedback,
      },
    });
    return sendSuccess(res, { complaint: updated });
  })
);
