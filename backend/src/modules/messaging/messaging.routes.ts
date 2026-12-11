import { ConversationType, NotificationType, Role } from '@prisma/client';
import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { authenticate } from '../../middleware/auth';
import { uploadMiddleware } from '../../middleware/upload';
import { emitToConversation, emitToUser, getOnlineUserIds } from '../../realtime/io';
import { AppError, asyncHandler } from '../../utils/AppError';
import { sendSuccess } from '../../utils/response';
import { createBulkNotifications } from '../notifications/notifications.service';

export const messagingRouter = Router();

messagingRouter.use(authenticate);

async function assertConversationMember(conversationId: string, userId: string) {
  const member = await prisma.conversationMember.findUnique({
    where: { conversationId_userId: { conversationId, userId } },
  });
  if (!member) {
    throw new AppError(403, 'You are not a member of this conversation', 'FORBIDDEN');
  }
  return member;
}

messagingRouter.get(
  '/directory',
  asyncHandler(async (req: Request, res: Response) => {
    const users = await prisma.user.findMany({
      where: { status: 'ACTIVE', id: { not: req.user!.id } },
      orderBy: [{ role: 'asc' }, { fullName: 'asc' }],
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        studentProfile: { select: { rollNumber: true, department: { select: { code: true } } } },
        facultyProfile: { select: { designation: true, department: { select: { code: true } } } },
      },
    });
    const onlineSet = new Set(getOnlineUserIds());
    return sendSuccess(res, {
      users: users.map((u) => ({ ...u, isOnline: onlineSet.has(u.id) })),
    });
  })
);

messagingRouter.get(
  '/conversations',
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const memberships = await prisma.conversationMember.findMany({
      where: { userId },
      include: {
        conversation: {
          include: {
            department: { select: { code: true, name: true } },
            course: { select: { code: true, name: true } },
            members: {
              include: {
                user: { select: { id: true, fullName: true, role: true, email: true } },
              },
            },
            messages: {
              take: 1,
              orderBy: { createdAt: 'desc' },
              include: { sender: { select: { id: true, fullName: true } } },
            },
          },
        },
      },
      orderBy: { conversation: { updatedAt: 'desc' } },
    });

    const onlineSet = new Set(getOnlineUserIds());

    const conversations = await Promise.all(
      memberships.map(async (m) => {
        const unreadCount = await prisma.message.count({
          where: {
            conversationId: m.conversationId,
            senderId: { not: userId },
            createdAt: { gt: m.lastReadAt },
          },
        });
        const conv = m.conversation;
        const otherMember =
          conv.type === ConversationType.DIRECT ? conv.members.find((mem) => mem.userId !== userId)?.user : null;

        return {
          id: conv.id,
          type: conv.type,
          name: conv.name || otherMember?.fullName || 'Direct Message',
          department: conv.department,
          course: conv.course,
          members: conv.members.map((mem) => ({
            ...mem.user,
            lastReadAt: mem.lastReadAt,
            isOnline: onlineSet.has(mem.userId),
          })),
          lastMessage: conv.messages[0] ?? null,
          unreadCount,
          updatedAt: conv.updatedAt,
        };
      })
    );

    return sendSuccess(res, { conversations });
  })
);

messagingRouter.post(
  '/conversations',
  asyncHandler(async (req: Request, res: Response) => {
    const schema = z.object({
      type: z.enum(['DIRECT', 'GROUP']),
      name: z.string().trim().min(2).max(100).optional(),
      memberIds: z.array(z.string().min(1)).min(1).max(30),
    });
    const body = schema.parse(req.body);
    const userId = req.user!.id;

    const targetIds = Array.from(new Set([userId, ...body.memberIds]));
    if (body.type === 'DIRECT' && targetIds.length !== 2) {
      throw new AppError(400, 'Direct conversation requires exactly one other participant', 'INVALID_DM');
    }

    // Verify all target users exist and are active
    const activeUsers = await prisma.user.findMany({
      where: { id: { in: targetIds }, status: 'ACTIVE' },
      select: { id: true, role: true },
    });
    if (activeUsers.length !== targetIds.length) {
      throw new AppError(400, 'One or more selected participants are invalid or inactive', 'INVALID_PARTICIPANTS');
    }

    if (body.type === 'DIRECT') {
      const otherId = targetIds.find((id) => id !== userId)!;
      const existing = await prisma.conversation.findFirst({
        where: {
          type: ConversationType.DIRECT,
          AND: [
            { members: { some: { userId } } },
            { members: { some: { userId: otherId } } },
          ],
        },
        include: { members: { include: { user: { select: { id: true, fullName: true, role: true } } } } },
      });
      if (existing) {
        return sendSuccess(res, { conversation: existing });
      }
    }

    if (body.type === 'GROUP' && req.user!.role === Role.STUDENT && targetIds.length > 12) {
      throw new AppError(403, 'Student study groups are limited to 12 members', 'GROUP_LIMIT');
    }

    const conversation = await prisma.conversation.create({
      data: {
        type: body.type as ConversationType,
        name: body.type === 'GROUP' ? body.name || 'Campus Study Group' : null,
        members: {
          create: targetIds.map((id) => ({ userId: id })),
        },
      },
      include: {
        members: { include: { user: { select: { id: true, fullName: true, role: true } } } },
      },
    });

    for (const memberId of targetIds) {
      emitToUser(memberId, 'conversation:created', { conversationId: conversation.id });
    }

    return sendSuccess(res, { conversation }, 201);
  })
);

messagingRouter.get(
  '/conversations/:id/messages',
  asyncHandler(async (req: Request, res: Response) => {
    await assertConversationMember(req.params.id, req.user!.id);

    const limit = Math.min(100, Math.max(10, Number(req.query.limit) || 50));
    const messages = await prisma.message.findMany({
      where: { conversationId: req.params.id },
      orderBy: { createdAt: 'asc' },
      take: limit,
      include: {
        sender: { select: { id: true, fullName: true, role: true } },
      },
    });

    // Update read timestamp
    await prisma.conversationMember.update({
      where: { conversationId_userId: { conversationId: req.params.id, userId: req.user!.id } },
      data: { lastReadAt: new Date() },
    });

    emitToConversation(req.params.id, 'conversation:read', {
      conversationId: req.params.id,
      userId: req.user!.id,
      readAt: new Date().toISOString(),
    });

    return sendSuccess(res, { messages });
  })
);

messagingRouter.post(
  '/conversations/:id/messages',
  uploadMiddleware.single('attachment'),
  asyncHandler(async (req: Request, res: Response) => {
    const conversationId = req.params.id;
    await assertConversationMember(conversationId, req.user!.id);

    const content = typeof req.body.content === 'string' ? req.body.content.trim() : '';
    if (!content && !req.file) {
      throw new AppError(400, 'Message text or attachment is required', 'EMPTY_MESSAGE');
    }

    const attachmentUrl = req.file ? `/api/v1/files/${req.file.filename}` : null;
    const message = await prisma.$transaction(async (tx) => {
      const msg = await tx.message.create({
        data: {
          conversationId,
          senderId: req.user!.id,
          content: content || (req.file ? `Shared file: ${req.file.originalname}` : ''),
          attachmentUrl,
          attachmentName: req.file?.originalname ?? null,
        },
        include: {
          sender: { select: { id: true, fullName: true, role: true } },
        },
      });
      await tx.conversation.update({
        where: { id: conversationId },
        data: { updatedAt: new Date() },
      });
      await tx.conversationMember.update({
        where: { conversationId_userId: { conversationId, userId: req.user!.id } },
        data: { lastReadAt: new Date() },
      });
      return msg;
    });

    emitToConversation(conversationId, 'message:new', message);

    const members = await prisma.conversationMember.findMany({
      where: { conversationId, userId: { not: req.user!.id } },
      select: { userId: true },
    });

    for (const m of members) {
      emitToUser(m.userId, 'conversation:updated', { conversationId, message });
    }

    await createBulkNotifications(
      members.map((m) => m.userId),
      {
        type: NotificationType.MESSAGE,
        title: `New message from ${req.user!.fullName}`,
        body: message.content.slice(0, 100),
        link: '/messages',
      }
    );

    return sendSuccess(res, { message }, 201);
  })
);

messagingRouter.post(
  '/conversations/:id/read',
  asyncHandler(async (req: Request, res: Response) => {
    await assertConversationMember(req.params.id, req.user!.id);
    const now = new Date();
    await prisma.conversationMember.update({
      where: { conversationId_userId: { conversationId: req.params.id, userId: req.user!.id } },
      data: { lastReadAt: now },
    });
    emitToConversation(req.params.id, 'conversation:read', {
      conversationId: req.params.id,
      userId: req.user!.id,
      readAt: now.toISOString(),
    });
    return sendSuccess(res, { readAt: now });
  })
);
