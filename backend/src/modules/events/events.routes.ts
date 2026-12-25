import crypto from 'crypto';
import { EventStatus, NotificationType, Prisma, RegistrationStatus, Role } from '@prisma/client';
import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { authenticate, requireRole } from '../../middleware/auth';
import { recordAuditLog } from '../../services/audit.service';
import { AppError, asyncHandler } from '../../utils/AppError';
import { hashToken } from '../../utils/crypto';
import { parsePagination, sendSuccess } from '../../utils/response';
import { createBulkNotifications, createNotification } from '../notifications/notifications.service';

export const eventsRouter = Router();

eventsRouter.use(authenticate);

const createEventSchema = z.object({
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().min(10).max(4000),
  category: z.string().trim().min(2).max(60),
  location: z.string().trim().min(2).max(150),
  startTime: z.string().datetime(),
  endTime: z.string().datetime(),
  registrationDeadline: z.string().datetime(),
  capacity: z.coerce.number().int().min(1).max(5000),
  bannerColor: z.enum(['indigo', 'emerald', 'amber', 'sky', 'rose']).optional().default('indigo'),
});

eventsRouter.get(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const user = req.user!;
    const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>, 20);
    const category = typeof req.query.category === 'string' && req.query.category ? req.query.category : undefined;
    const statusParam = typeof req.query.status === 'string' && req.query.status ? (req.query.status as EventStatus) : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const mine = req.query.mine === 'true';
    const upcoming = req.query.upcoming === 'true';

    const where: Prisma.EventWhereInput = {
      ...(category ? { category } : {}),
      ...(upcoming ? { startTime: { gte: new Date() } } : {}),
      ...(mine
        ? { registrations: { some: { userId: user.id, status: { not: RegistrationStatus.CANCELLED } } } }
        : {}),
      ...(user.role === Role.STUDENT
        ? { status: statusParam === EventStatus.COMPLETED ? EventStatus.COMPLETED : EventStatus.APPROVED }
        : statusParam
        ? { status: statusParam }
        : user.role === Role.FACULTY
        ? { OR: [{ status: EventStatus.APPROVED }, { organizerId: user.id }] }
        : {}),
      ...(search
        ? {
            AND: [{ OR: [
              { title: { contains: search, mode: 'insensitive' } },
              { description: { contains: search, mode: 'insensitive' } },
              { location: { contains: search, mode: 'insensitive' } },
            ] }],
          }
        : {}),
    };

    const [events, total] = await Promise.all([
      prisma.event.findMany({
        where,
        skip,
        take: limit,
        orderBy: { startTime: 'asc' },
        include: {
          organizer: { select: { id: true, fullName: true, role: true } },
          registrations: {
            where: { userId: user.id },
            select: {
              id: true,
              status: true,
              qrToken: true,
              registeredAt: true,
              feedbackRating: true,
              feedbackComment: true,
              checkIn: { select: { checkedInAt: true } },
            },
          },
          _count: {
            select: {
              registrations: { where: { status: { in: [RegistrationStatus.REGISTERED, RegistrationStatus.ATTENDED] } } },
              checkIns: true,
            },
          },
        },
      }),
      prisma.event.count({ where }),
    ]);

    // Also get waitlist counts
    const waitlistCounts = await prisma.eventRegistration.groupBy({
      by: ['eventId'],
      where: { eventId: { in: events.map((e) => e.id) }, status: RegistrationStatus.WAITLISTED },
      _count: { _all: true },
    });
    const waitlistMap = new Map(waitlistCounts.map((w) => [w.eventId, w._count._all]));

    const items = events.map((e) => ({
      ...e,
      registeredCount: e._count.registrations,
      waitlistCount: waitlistMap.get(e.id) ?? 0,
      checkInCount: e._count.checkIns,
      myRegistration: e.registrations[0] ?? null,
      registrations: undefined,
      _count: undefined,
    }));

    return sendSuccess(res, { events: items }, 200, {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    });
  })
);

eventsRouter.post(
  '/',
  requireRole(Role.FACULTY, Role.ADMIN),
  asyncHandler(async (req: Request, res: Response) => {
    const body = createEventSchema.parse(req.body);
    const startTime = new Date(body.startTime);
    const endTime = new Date(body.endTime);
    const registrationDeadline = new Date(body.registrationDeadline);

    if (endTime <= startTime) {
      throw new AppError(400, 'Event end time must be after start time', 'INVALID_TIME_RANGE');
    }
    if (registrationDeadline > endTime) {
      throw new AppError(400, 'Registration deadline must be before event end time', 'INVALID_DEADLINE');
    }

    const isAdmin = req.user!.role === Role.ADMIN;
    const event = await prisma.event.create({
      data: {
        title: body.title,
        description: body.description,
        category: body.category,
        location: body.location,
        startTime,
        endTime,
        registrationDeadline,
        capacity: body.capacity,
        bannerColor: body.bannerColor,
        status: isAdmin ? EventStatus.APPROVED : EventStatus.PENDING,
        organizerId: req.user!.id,
        approvedById: isAdmin ? req.user!.id : null,
      },
      include: { organizer: { select: { id: true, fullName: true } } },
    });

    if (!isAdmin) {
      const admins = await prisma.user.findMany({ where: { role: Role.ADMIN, status: 'ACTIVE' }, select: { id: true } });
      await createBulkNotifications(
        admins.map((a) => a.id),
        {
          type: NotificationType.EVENT,
          title: 'Event Approval Needed',
          body: `${event.title} submitted by ${req.user!.fullName}.`,
          link: '/events',
        }
      );
    }

    return sendSuccess(res, { event }, 201);
  })
);

eventsRouter.patch(
  '/:id/review',
  requireRole(Role.ADMIN),
  asyncHandler(async (req: Request, res: Response) => {
    const schema = z.object({
      decision: z.enum(['APPROVED', 'REJECTED', 'CANCELLED']),
      rejectionReason: z.string().trim().max(500).optional(),
    });
    const body = schema.parse(req.body);

    const existing = await prisma.event.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError(404, 'Event not found', 'NOT_FOUND');

    const updated = await prisma.event.update({
      where: { id: existing.id },
      data: {
        status: body.decision as EventStatus,
        approvedById: body.decision === 'APPROVED' ? req.user!.id : existing.approvedById,
        rejectionReason: body.decision === 'REJECTED' ? body.rejectionReason ?? 'Declined by administrator' : null,
      },
    });

    await createNotification({
      userId: existing.organizerId,
      type: NotificationType.EVENT,
      title: `Event ${body.decision === 'APPROVED' ? 'Approved' : body.decision === 'REJECTED' ? 'Rejected' : 'Cancelled'}`,
      body: `${existing.title} has been ${body.decision.toLowerCase()}.`,
      link: '/events',
    });

    await recordAuditLog({
      actorId: req.user!.id,
      action: `EVENT_${body.decision}`,
      entityType: 'Event',
      entityId: existing.id,
      ipAddress: req.ip,
    });

    return sendSuccess(res, { event: updated });
  })
);

// Transactional Event Registration (prevents overbooking & duplicates)
eventsRouter.post(
  '/:id/register',
  asyncHandler(async (req: Request, res: Response) => {
    const eventId = req.params.id;
    const userId = req.user!.id;

    const result = await prisma.$transaction(async (tx) => {
      // Lock the event row to serialize concurrent registrations
      const locked = await tx.$queryRaw<
        Array<{ id: string; capacity: number; status: string; registrationDeadline: Date; title: string }>
      >`SELECT id, capacity, status::text, "registrationDeadline", title FROM "Event" WHERE id = ${eventId} FOR UPDATE`;

      if (locked.length === 0) {
        throw new AppError(404, 'Event not found', 'NOT_FOUND');
      }
      const event = locked[0];

      if (event.status !== 'APPROVED') {
        throw new AppError(400, 'Registration is only open for approved events', 'EVENT_NOT_APPROVED');
      }
      if (new Date(event.registrationDeadline) < new Date()) {
        throw new AppError(400, 'Registration deadline has passed', 'DEADLINE_PASSED');
      }

      const existingReg = await tx.eventRegistration.findUnique({
        where: { eventId_userId: { eventId, userId } },
      });
      if (existingReg && existingReg.status !== RegistrationStatus.CANCELLED) {
        throw new AppError(409, 'You are already registered or waitlisted for this event', 'DUPLICATE_REGISTRATION');
      }

      const activeCount = await tx.eventRegistration.count({
        where: {
          eventId,
          status: { in: [RegistrationStatus.REGISTERED, RegistrationStatus.ATTENDED] },
        },
      });

      const isWaitlisted = activeCount >= event.capacity;
      const qrToken = isWaitlisted ? null : 'CC-EVT-' + crypto.randomBytes(12).toString('hex').toUpperCase();
      const qrTokenHash = qrToken ? hashToken(qrToken) : null;

      const registration = existingReg
        ? await tx.eventRegistration.update({
            where: { id: existingReg.id },
            data: {
              status: isWaitlisted ? RegistrationStatus.WAITLISTED : RegistrationStatus.REGISTERED,
              qrToken,
              qrTokenHash,
              registeredAt: new Date(),
              cancelledAt: null,
            },
          })
        : await tx.eventRegistration.create({
            data: {
              eventId,
              userId,
              status: isWaitlisted ? RegistrationStatus.WAITLISTED : RegistrationStatus.REGISTERED,
              qrToken,
              qrTokenHash,
            },
          });

      return { registration, eventTitle: event.title, isWaitlisted };
    });

    await createNotification({
      userId,
      type: NotificationType.EVENT,
      title: result.isWaitlisted ? 'Added to Event Waitlist' : 'Event Registration Confirmed',
      body: result.isWaitlisted
        ? `You are on the waitlist for ${result.eventTitle}.`
        : `Your QR check-in pass for ${result.eventTitle} is ready.`,
      link: '/events',
    });

    return sendSuccess(res, { registration: result.registration }, 201);
  })
);

// Transactional Cancellation + FIFO Waitlist Promotion
eventsRouter.post(
  '/:id/cancel',
  asyncHandler(async (req: Request, res: Response) => {
    const eventId = req.params.id;
    const userId = req.user!.id;

    const outcome = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Event" WHERE id = ${eventId} FOR UPDATE`;

      const reg = await tx.eventRegistration.findUnique({
        where: { eventId_userId: { eventId, userId } },
        include: { event: { select: { title: true } } },
      });

      if (!reg || reg.status === RegistrationStatus.CANCELLED) {
        throw new AppError(404, 'Active registration not found', 'NOT_FOUND');
      }
      if (reg.status === RegistrationStatus.ATTENDED) {
        throw new AppError(400, 'Cannot cancel after checking in', 'ALREADY_ATTENDED');
      }

      const wasConfirmed = reg.status === RegistrationStatus.REGISTERED;

      await tx.eventRegistration.update({
        where: { id: reg.id },
        data: {
          status: RegistrationStatus.CANCELLED,
          qrToken: null,
          qrTokenHash: null,
          cancelledAt: new Date(),
        },
      });

      let promotedUserId: string | null = null;
      if (wasConfirmed) {
        const nextWaitlisted = await tx.eventRegistration.findFirst({
          where: { eventId, status: RegistrationStatus.WAITLISTED },
          orderBy: { registeredAt: 'asc' },
        });
        if (nextWaitlisted) {
          const qrToken = 'CC-EVT-' + crypto.randomBytes(12).toString('hex').toUpperCase();
          await tx.eventRegistration.update({
            where: { id: nextWaitlisted.id },
            data: {
              status: RegistrationStatus.REGISTERED,
              qrToken,
              qrTokenHash: hashToken(qrToken),
            },
          });
          promotedUserId = nextWaitlisted.userId;
        }
      }

      return { promotedUserId, eventTitle: reg.event.title };
    });

    if (outcome.promotedUserId) {
      await createNotification({
        userId: outcome.promotedUserId,
        type: NotificationType.EVENT,
        title: 'Waitlist Spot Confirmed!',
        body: `A spot opened up for ${outcome.eventTitle}. Your QR pass is now available.`,
        link: '/events',
      });
    }

    return sendSuccess(res, { message: 'Registration cancelled' });
  })
);

// Single-use QR Check-In Validation (Faculty / Admin)
eventsRouter.post(
  '/:id/check-in',
  requireRole(Role.FACULTY, Role.ADMIN),
  asyncHandler(async (req: Request, res: Response) => {
    const qrToken = typeof req.body.qrToken === 'string' ? req.body.qrToken.trim() : '';
    if (!qrToken) {
      throw new AppError(400, 'QR token is required', 'MISSING_QR_TOKEN');
    }

    const eventId = req.params.id;
    const tokenHash = hashToken(qrToken);

    const checkInResult = await prisma.$transaction(async (tx) => {
      // Match registration and cancellation lock order before reading QR state.
      await tx.$queryRaw`SELECT id FROM "Event" WHERE id = ${eventId} FOR UPDATE`;
      const reg = await tx.eventRegistration.findUnique({
        where: { qrTokenHash: tokenHash },
        include: {
          user: { select: { id: true, fullName: true, email: true } },
          checkIn: true,
          event: { select: { id: true, title: true } },
        },
      });

      if (!reg || reg.eventId !== eventId) {
        throw new AppError(404, 'Invalid QR check-in token for this event', 'INVALID_QR_TOKEN');
      }
      if (reg.checkIn || reg.status === RegistrationStatus.ATTENDED) {
        throw new AppError(409, 'This QR check-in token has already been used', 'QR_ALREADY_USED');
      }
      if (reg.status !== RegistrationStatus.REGISTERED) {
        throw new AppError(400, `Cannot check in a ${reg.status.toLowerCase()} registration`, 'INVALID_REG_STATUS');
      }

      const checkIn = await tx.eventCheckIn.create({
        data: {
          registrationId: reg.id,
          eventId,
          checkedInById: req.user!.id,
        },
      });

      await tx.eventRegistration.update({
        where: { id: reg.id },
        data: { status: RegistrationStatus.ATTENDED },
      });

      return { checkIn, attendee: reg.user, eventTitle: reg.event.title };
    });

    return sendSuccess(res, checkInResult);
  })
);

// Event Feedback
eventsRouter.post(
  '/:id/feedback',
  asyncHandler(async (req: Request, res: Response) => {
    const schema = z.object({
      rating: z.coerce.number().int().min(1).max(5),
      comment: z.string().trim().max(1000).optional(),
    });
    const body = schema.parse(req.body);

    const reg = await prisma.eventRegistration.findUnique({
      where: { eventId_userId: { eventId: req.params.id, userId: req.user!.id } },
    });
    if (!reg || (reg.status !== RegistrationStatus.REGISTERED && reg.status !== RegistrationStatus.ATTENDED)) {
      throw new AppError(403, 'Only registered or attended participants can submit feedback', 'FORBIDDEN');
    }

    const updated = await prisma.eventRegistration.update({
      where: { id: reg.id },
      data: { feedbackRating: body.rating, feedbackComment: body.comment },
    });
    return sendSuccess(res, { registration: updated });
  })
);

// Event Analytics (Admin / Organizer)
eventsRouter.get(
  '/:id/analytics',
  requireRole(Role.FACULTY, Role.ADMIN),
  asyncHandler(async (req: Request, res: Response) => {
    const event = await prisma.event.findUnique({
      where: { id: req.params.id },
      include: {
        registrations: {
          include: { user: { select: { id: true, fullName: true, email: true, role: true } } },
        },
        checkIns: true,
      },
    });
    if (!event) throw new AppError(404, 'Event not found', 'NOT_FOUND');
    if (req.user!.role !== Role.ADMIN && event.organizerId !== req.user!.id) {
      throw new AppError(403, 'Not authorized to view analytics for this event', 'FORBIDDEN');
    }

    const registered = event.registrations.filter((r) => r.status === RegistrationStatus.REGISTERED).length;
    const attended = event.registrations.filter((r) => r.status === RegistrationStatus.ATTENDED).length;
    const waitlisted = event.registrations.filter((r) => r.status === RegistrationStatus.WAITLISTED).length;
    const cancelled = event.registrations.filter((r) => r.status === RegistrationStatus.CANCELLED).length;
    const rated = event.registrations.filter((r) => r.feedbackRating !== null);
    const avgRating =
      rated.length > 0 ? Math.round((rated.reduce((s, r) => s + (r.feedbackRating || 0), 0) / rated.length) * 10) / 10 : null;

    return sendSuccess(res, {
      event: { id: event.id, title: event.title, capacity: event.capacity },
      summary: {
        confirmedSpots: registered + attended,
        attended,
        waitlisted,
        cancelled,
        attendanceRate: registered + attended > 0 ? Math.round((attended / (registered + attended)) * 100) : 0,
        averageRating: avgRating,
        feedbackCount: rated.length,
      },
      registrations: event.registrations.map((r) => ({
        id: r.id,
        user: r.user,
        status: r.status,
        registeredAt: r.registeredAt,
        feedbackRating: r.feedbackRating,
        feedbackComment: r.feedbackComment,
      })),
    });
  })
);
