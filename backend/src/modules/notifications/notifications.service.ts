import { NotificationType } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { emitToUser } from '../../realtime/io';

export async function createNotification(params: {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  link?: string;
}) {
  const user = await prisma.user.findUnique({
    where: { id: params.userId },
    select: { notificationPrefs: true },
  });

  const prefs = (user?.notificationPrefs as Record<string, boolean> | null) ?? {};
  const prefKeyMap: Record<NotificationType, string> = {
    ANNOUNCEMENT: 'announcements',
    ASSIGNMENT: 'assignments',
    EVENT: 'events',
    COMPLAINT: 'complaints',
    MESSAGE: 'messages',
    SYSTEM: 'system',
  };
  const key = prefKeyMap[params.type];
  if (key && prefs[key] === false) {
    return null;
  }

  const notification = await prisma.notification.create({
    data: {
      userId: params.userId,
      type: params.type,
      title: params.title,
      body: params.body,
      link: params.link ?? null,
    },
  });

  emitToUser(params.userId, 'notification:new', notification);
  return notification;
}

export async function createBulkNotifications(
  userIds: string[],
  payload: { type: NotificationType; title: string; body: string; link?: string }
) {
  const uniqueIds = Array.from(new Set(userIds));
  await Promise.all(uniqueIds.map((userId) => createNotification({ userId, ...payload })));
}
