import {
  AnnouncementPriority,
  AnnouncementScope,
  AnnouncementStatus,
  NotificationType,
  Prisma,
  Role,
} from '@prisma/client';
import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { authenticate, requireRole } from '../../middleware/auth';
import { uploadMiddleware } from '../../middleware/upload';
import { AppError, asyncHandler } from '../../utils/AppError';
import { parsePagination, sendSuccess } from '../../utils/response';
import { createBulkNotifications } from '../notifications/notifications.service';

export const announcementsRouter = Router();

announcementsRouter.use(authenticate);

const announcementSchema = z.object({
  title: z.string().trim().min(3).max(180),
  content: z.string().trim().min(5).max(5000),
  priority: z.nativeEnum(AnnouncementPriority).default(AnnouncementPriority.NORMAL),
  scope: z.nativeEnum(AnnouncementScope).default(AnnouncementScope.CAMPUS),
  targetDepartmentId: z.string().nullable().optional(),
  targetSemesterId: z.string().nullable().optional(),
  targetRole: z.nativeEnum(Role).nullable().optional(),
  isPinned: z.coerce.boolean().optional().default(false),
  status: z.nativeEnum(AnnouncementStatus).optional().default(AnnouncementStatus.PUBLISHED),
  publishAt: z.string().datetime().optional(),
  expiresAt: z.string().datetime().nullable().optional(),
});

function buildAudienceWhere(user: Express.Request['user']): Prisma.AnnouncementWhereInput {
  if (!user) return { id: 'never' };
  if (user.role === Role.ADMIN) return {};

  const audienceBranches: Prisma.AnnouncementWhereInput[] = [
    { scope: AnnouncementScope.CAMPUS },
    { scope: AnnouncementScope.ROLE, targetRole: user.role },
    { authorId: user.id },
  ];

  if (user.departmentId) {
    audienceBranches.push({ scope: AnnouncementScope.DEPARTMENT, targetDepartmentId: user.departmentId });
  }
  if (user.semesterId) {
    audienceBranches.push({ scope: AnnouncementScope.SEMESTER, targetSemesterId: user.semesterId });
  } else if (user.role === Role.FACULTY) {
    audienceBranches.push({ scope: AnnouncementScope.SEMESTER });
  }

  return { OR: audienceBranches };
}

announcementsRouter.get(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const user = req.user!;
    const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>, 20);
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const priority = typeof req.query.priority === 'string' && req.query.priority ? (req.query.priority as AnnouncementPriority) : undefined;
    const scope = typeof req.query.scope === 'string' && req.query.scope ? (req.query.scope as AnnouncementScope) : undefined;
    const bookmarkedOnly = req.query.bookmarked === 'true';
    const includeAll = req.query.includeAll === 'true' && user.role === Role.ADMIN;
    const now = new Date();

    const where: Prisma.AnnouncementWhereInput = {
      ...buildAudienceWhere(user),
      ...(priority ? { priority } : {}),
      ...(scope ? { scope } : {}),
      ...(bookmarkedOnly
        ? { reads: { some: { userId: user.id, isBookmarked: true } } }
        : {}),
      ...(includeAll
        ? {}
        : {
            status: AnnouncementStatus.PUBLISHED,
            publishAt: { lte: now },
            AND: [{ OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] }],
          }),
      ...(search
        ? {
            OR: [
              { title: { contains: search, mode: 'insensitive' } },
              { content: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [announcements, total] = await Promise.all([
      prisma.announcement.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ isPinned: 'desc' }, { publishAt: 'desc' }],
        include: {
          author: { select: { id: true, fullName: true, role: true } },
          targetDepartment: { select: { id: true, code: true, name: true } },
          targetSemester: { select: { id: true, code: true, name: true } },
          reads: { where: { userId: user.id }, select: { readAt: true, isBookmarked: true } },
        },
      }),
      prisma.announcement.count({ where }),
    ]);

    const items = announcements.map((a) => ({
      ...a,
      isRead: a.reads.length > 0,
      isBookmarked: a.reads[0]?.isBookmarked ?? false,
      reads: undefined,
    }));

    return sendSuccess(res, { announcements: items }, 200, {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    });
  })
);

announcementsRouter.post(
  '/',
  requireRole(Role.FACULTY, Role.ADMIN),
  uploadMiddleware.single('attachment'),
  asyncHandler(async (req: Request, res: Response) => {
    const body = announcementSchema.parse(req.body);
    const user = req.user!;

    if (user.role === Role.FACULTY) {
      if (body.scope === AnnouncementScope.CAMPUS && !user.departmentId) {
        throw new AppError(403, 'Faculty can only publish department or semester announcements', 'FORBIDDEN');
      }
      if (body.scope === AnnouncementScope.DEPARTMENT && body.targetDepartmentId && body.targetDepartmentId !== user.departmentId) {
        throw new AppError(403, 'Faculty cannot publish announcements for another department', 'FORBIDDEN');
      }
    }

    const attachmentUrl = req.file ? `/api/v1/files/${req.file.filename}` : null;
    const announcement = await prisma.announcement.create({
      data: {
        title: body.title,
        content: body.content,
        priority: body.priority,
        scope: body.scope,
        targetDepartmentId: body.scope === AnnouncementScope.DEPARTMENT ? body.targetDepartmentId ?? user.departmentId ?? null : null,
        targetSemesterId: body.scope === AnnouncementScope.SEMESTER ? body.targetSemesterId ?? null : null,
        targetRole: body.scope === AnnouncementScope.ROLE ? body.targetRole ?? null : null,
        isPinned: user.role === Role.ADMIN ? body.isPinned : false,
        status: body.status,
        publishAt: body.publishAt ? new Date(body.publishAt) : new Date(),
        expiresAt: body.expiresAt ? new Date(body.expiresAt) : null,
        attachmentUrl,
        attachmentName: req.file?.originalname ?? null,
        authorId: user.id,
      },
      include: {
        author: { select: { id: true, fullName: true, role: true } },
      },
    });

    if (announcement.status === AnnouncementStatus.PUBLISHED && announcement.publishAt <= new Date()) {
      const targetUsers = await prisma.user.findMany({
        where: {
          status: 'ACTIVE',
          id: { not: user.id },
          ...(announcement.scope === AnnouncementScope.ROLE && announcement.targetRole ? { role: announcement.targetRole } : {}),
          ...(announcement.scope === AnnouncementScope.DEPARTMENT && announcement.targetDepartmentId
            ? {
                OR: [
                  { studentProfile: { departmentId: announcement.targetDepartmentId } },
                  { facultyProfile: { departmentId: announcement.targetDepartmentId } },
                ],
              }
            : {}),
          ...(announcement.scope === AnnouncementScope.SEMESTER && announcement.targetSemesterId
            ? { studentProfile: { semesterId: announcement.targetSemesterId } }
            : {}),
        },
        select: { id: true },
      });
      await createBulkNotifications(
        targetUsers.map((u) => u.id),
        {
          type: NotificationType.ANNOUNCEMENT,
          title: `Announcement: ${announcement.title}`,
          body: announcement.content.slice(0, 120),
          link: '/announcements',
        }
      );
    }

    return sendSuccess(res, { announcement }, 201);
  })
);

announcementsRouter.patch(
  '/:id',
  requireRole(Role.FACULTY, Role.ADMIN),
  asyncHandler(async (req: Request, res: Response) => {
    const existing = await prisma.announcement.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError(404, 'Announcement not found', 'NOT_FOUND');

    if (req.user!.role !== Role.ADMIN && existing.authorId !== req.user!.id) {
      throw new AppError(403, 'You can only edit announcements you authored', 'FORBIDDEN');
    }

    const body = announcementSchema.partial().parse(req.body);
    const updated = await prisma.announcement.update({
      where: { id: existing.id },
      data: {
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.content !== undefined ? { content: body.content } : {}),
        ...(body.priority !== undefined ? { priority: body.priority } : {}),
        ...(body.isPinned !== undefined && req.user!.role === Role.ADMIN ? { isPinned: body.isPinned } : {}),
        ...(body.status !== undefined ? { status: body.status } : {}),
        ...(body.expiresAt !== undefined ? { expiresAt: body.expiresAt ? new Date(body.expiresAt) : null } : {}),
      },
    });

    return sendSuccess(res, { announcement: updated });
  })
);

announcementsRouter.post(
  '/:id/read',
  asyncHandler(async (req: Request, res: Response) => {
    const read = await prisma.announcementRead.upsert({
      where: { announcementId_userId: { announcementId: req.params.id, userId: req.user!.id } },
      update: { readAt: new Date() },
      create: { announcementId: req.params.id, userId: req.user!.id },
    });
    return sendSuccess(res, { read });
  })
);

announcementsRouter.post(
  '/:id/bookmark',
  asyncHandler(async (req: Request, res: Response) => {
    const existing = await prisma.announcementRead.findUnique({
      where: { announcementId_userId: { announcementId: req.params.id, userId: req.user!.id } },
    });
    const nextBookmarked = !(existing?.isBookmarked ?? false);
    const record = await prisma.announcementRead.upsert({
      where: { announcementId_userId: { announcementId: req.params.id, userId: req.user!.id } },
      update: { isBookmarked: nextBookmarked },
      create: { announcementId: req.params.id, userId: req.user!.id, isBookmarked: nextBookmarked },
    });
    return sendSuccess(res, { isBookmarked: record.isBookmarked });
  })
);
