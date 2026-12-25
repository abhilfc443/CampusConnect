import bcrypt from 'bcrypt';
import { AccountStatus } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { env } from '../../config/env';
import { AppError } from '../../utils/AppError';
import { generateOpaqueToken, hashToken, signAccessToken } from '../../utils/crypto';
import { recordAuditLog } from '../../services/audit.service';

const BCRYPT_ROUNDS = 10;

const publicUserSelect = {
  id: true,
  email: true,
  fullName: true,
  role: true,
  status: true,
  avatarUrl: true,
  phone: true,
  bio: true,
  notificationPrefs: true,
  lastLoginAt: true,
  createdAt: true,
  studentProfile: {
    select: {
      id: true,
      rollNumber: true,
      enrollmentYear: true,
      interests: true,
      hostelBlock: true,
      guardianContact: true,
      department: { select: { id: true, code: true, name: true } },
      semester: { select: { id: true, code: true, name: true, number: true } },
    },
  },
  facultyProfile: {
    select: {
      id: true,
      employeeId: true,
      designation: true,
      officeRoom: true,
      specialization: true,
      department: { select: { id: true, code: true, name: true } },
    },
  },
};

export async function loginUser(params: {
  email: string;
  password: string;
  userAgent?: string;
  ipAddress?: string;
}) {
  const user = await prisma.user.findUnique({
    where: { email: params.email.toLowerCase() },
    include: {
      studentProfile: { include: { department: true, semester: true } },
      facultyProfile: { include: { department: true } },
    },
  });

  if (!user || !user.passwordHash) {
    throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const isValid = await bcrypt.compare(params.password, user.passwordHash);
  if (!isValid) {
    throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }

  if (user.status === AccountStatus.PENDING) {
    throw new AppError(403, 'Account is pending activation. Please activate via your invitation link.', 'ACCOUNT_PENDING');
  }

  if (user.status === AccountStatus.DEACTIVATED) {
    throw new AppError(403, 'This account has been deactivated. Contact a campus administrator.', 'ACCOUNT_DEACTIVATED');
  }

  const rawRefreshToken = generateOpaqueToken(40);
  const refreshExpiresAt = new Date(Date.now() + env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000);

  const [session] = await prisma.$transaction([
    prisma.refreshSession.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(rawRefreshToken),
        userAgent: params.userAgent?.slice(0, 250) ?? null,
        ipAddress: params.ipAddress ?? null,
        expiresAt: refreshExpiresAt,
      },
    }),
    prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    }),
  ]);

  const accessToken = signAccessToken({
    sub: user.id,
    email: user.email,
    role: user.role,
    fullName: user.fullName,
  });

  await recordAuditLog({
    actorId: user.id,
    action: 'USER_LOGIN',
    entityType: 'User',
    entityId: user.id,
    ipAddress: params.ipAddress,
  });

  const safeUser = await prisma.user.findUniqueOrThrow({
    where: { id: user.id },
    select: publicUserSelect,
  });

  return {
    user: safeUser,
    accessToken,
    refreshToken: rawRefreshToken,
    sessionId: session.id,
  };
}

export async function rotateRefreshSession(params: {
  rawRefreshToken: string;
  userAgent?: string;
  ipAddress?: string;
}) {
  const tokenHash = hashToken(params.rawRefreshToken);
  const existing = await prisma.refreshSession.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (!existing) {
    throw new AppError(401, 'Invalid refresh session', 'SESSION_INVALID');
  }

  if (existing.revokedAt) {
    // Reuse detected — revoke all active sessions for this user for safety
    await prisma.refreshSession.updateMany({
      where: { userId: existing.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    throw new AppError(401, 'Session token reuse detected. Please sign in again.', 'SESSION_REVOKED');
  }

  if (existing.expiresAt < new Date()) {
    throw new AppError(401, 'Refresh session expired. Please sign in again.', 'SESSION_EXPIRED');
  }

  if (existing.user.status !== AccountStatus.ACTIVE) {
    throw new AppError(403, 'Account is not active', 'ACCOUNT_INACTIVE');
  }

  const nextRawRefresh = generateOpaqueToken(40);
  const nextExpiresAt = new Date(Date.now() + env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000);

  const rotated = await prisma.$transaction(async (tx) => {
    // Consume the old token only if it still has not been revoked. Two
    // concurrent readers can observe the same valid row before either writes.
    const { count } = await tx.refreshSession.updateMany({
      where: { id: existing.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    if (count !== 1) {
      // Match the reuse policy above, including the successor created by the
      // winning transaction. Return rather than throwing so revocation commits.
      await tx.refreshSession.updateMany({
        where: { userId: existing.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      return false;
    }

    await tx.refreshSession.create({
      data: {
        userId: existing.userId,
        tokenHash: hashToken(nextRawRefresh),
        userAgent: params.userAgent?.slice(0, 250) ?? null,
        ipAddress: params.ipAddress ?? null,
        expiresAt: nextExpiresAt,
      },
    });
    return true;
  });

  if (!rotated) {
    throw new AppError(401, 'Session token reuse detected. Please sign in again.', 'SESSION_REVOKED');
  }

  const accessToken = signAccessToken({
    sub: existing.user.id,
    email: existing.user.email,
    role: existing.user.role,
    fullName: existing.user.fullName,
  });

  const safeUser = await prisma.user.findUniqueOrThrow({
    where: { id: existing.userId },
    select: publicUserSelect,
  });

  return {
    user: safeUser,
    accessToken,
    refreshToken: nextRawRefresh,
  };
}

export async function logoutSession(rawRefreshToken?: string) {
  if (!rawRefreshToken) return;
  const tokenHash = hashToken(rawRefreshToken);
  await prisma.refreshSession.updateMany({
    where: { tokenHash, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function activateInvitedAccount(params: {
  token: string;
  password: string;
  fullName?: string;
  ipAddress?: string;
}) {
  const tokenHash = hashToken(params.token);
  const user = await prisma.user.findUnique({
    where: { inviteTokenHash: tokenHash },
  });

  if (!user || !user.inviteExpiresAt || user.inviteExpiresAt < new Date()) {
    throw new AppError(400, 'Invalid or expired invitation token', 'INVALID_INVITE_TOKEN');
  }

  if (user.status !== AccountStatus.PENDING) {
    throw new AppError(400, 'This account has already been activated', 'ALREADY_ACTIVATED');
  }

  const passwordHash = await bcrypt.hash(params.password, BCRYPT_ROUNDS);

  const { count } = await prisma.user.updateMany({
    where: {
      id: user.id,
      status: AccountStatus.PENDING,
      inviteTokenHash: tokenHash,
      inviteExpiresAt: { gte: new Date() },
    },
    data: {
      passwordHash,
      fullName: params.fullName ?? user.fullName,
      status: AccountStatus.ACTIVE,
      inviteTokenHash: null,
      inviteExpiresAt: null,
    },
  });
  if (!count) throw new AppError(400, 'Invalid or expired invitation token', 'INVALID_INVITE_TOKEN');

  const updated = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: publicUserSelect });

  await recordAuditLog({
    actorId: user.id,
    action: 'ACCOUNT_ACTIVATED',
    entityType: 'User',
    entityId: user.id,
    ipAddress: params.ipAddress,
  });

  return updated;
}

export async function requestPasswordReset(email: string, ipAddress?: string) {
  const unavailable = {
    message: 'Email delivery is unavailable. Contact your campus administrator for help resetting your password.',
    smtpConfigured: false,
    emailDispatched: false,
  };
  if (env.NODE_ENV === 'production') return unavailable;

  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
  if (!user || user.status !== AccountStatus.ACTIVE) return unavailable;

  const rawResetToken = generateOpaqueToken(32);
  const resetExpiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

  await prisma.user.update({
    where: { id: user.id },
    data: {
      resetTokenHash: hashToken(rawResetToken),
      resetExpiresAt,
    },
  });

  await recordAuditLog({
    actorId: user.id,
    action: 'PASSWORD_RESET_REQUESTED',
    entityType: 'User',
    entityId: user.id,
    ipAddress,
  });

  return {
    ...unavailable,
    message: 'A development reset token is available below.',
    devResetToken: rawResetToken,
  };
}

export async function resetPasswordWithToken(token: string, newPassword: string, ipAddress?: string) {
  const tokenHash = hashToken(token);
  const user = await prisma.user.findUnique({
    where: { resetTokenHash: tokenHash },
  });

  if (!user || !user.resetExpiresAt || user.resetExpiresAt < new Date()) {
    throw new AppError(400, 'Invalid or expired password reset token', 'INVALID_RESET_TOKEN');
  }

  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);

  await prisma.$transaction(async (tx) => {
    const { count } = await tx.user.updateMany({
      where: {
        id: user.id,
        status: AccountStatus.ACTIVE,
        resetTokenHash: tokenHash,
        resetExpiresAt: { gte: new Date() },
      },
      data: { passwordHash, resetTokenHash: null, resetExpiresAt: null },
    });
    if (!count) throw new AppError(400, 'Invalid or expired password reset token', 'INVALID_RESET_TOKEN');

    await tx.refreshSession.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  });

  await recordAuditLog({
    actorId: user.id,
    action: 'PASSWORD_RESET_COMPLETED',
    entityType: 'User',
    entityId: user.id,
    ipAddress,
  });
}

export async function changeUserPassword(params: {
  userId: string;
  currentPassword: string;
  newPassword: string;
  ipAddress?: string;
}) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: params.userId } });
  if (!user.passwordHash) {
    throw new AppError(400, 'Password cannot be changed for this account', 'NO_PASSWORD');
  }

  const matches = await bcrypt.compare(params.currentPassword, user.passwordHash);
  if (!matches) {
    throw new AppError(400, 'Current password is incorrect', 'WRONG_PASSWORD');
  }

  const passwordHash = await bcrypt.hash(params.newPassword, BCRYPT_ROUNDS);
  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    }),
    prisma.refreshSession.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ]);

  await recordAuditLog({
    actorId: user.id,
    action: 'PASSWORD_CHANGED',
    entityType: 'User',
    entityId: user.id,
    ipAddress: params.ipAddress,
  });
}

export async function getUserProfile(userId: string) {
  return prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: publicUserSelect,
  });
}

export async function updateUserProfile(
  userId: string,
  data: {
    fullName?: string;
    phone?: string | null;
    bio?: string | null;
    interests?: string[];
    hostelBlock?: string | null;
    guardianContact?: string | null;
    officeRoom?: string | null;
    specialization?: string | null;
    notificationPrefs?: Record<string, boolean | undefined>;
  }
) {
  const existing = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    include: { studentProfile: true, facultyProfile: true },
  });

  const currentPrefs = (existing.notificationPrefs as Record<string, boolean>) ?? {};
  const mergedPrefs = data.notificationPrefs
    ? { ...currentPrefs, ...Object.fromEntries(Object.entries(data.notificationPrefs).filter(([, v]) => v !== undefined)) }
    : undefined;

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: {
        ...(data.fullName !== undefined ? { fullName: data.fullName } : {}),
        ...(data.phone !== undefined ? { phone: data.phone } : {}),
        ...(data.bio !== undefined ? { bio: data.bio } : {}),
        ...(mergedPrefs !== undefined ? { notificationPrefs: mergedPrefs } : {}),
      },
    });

    if (existing.studentProfile) {
      await tx.studentProfile.update({
        where: { userId },
        data: {
          ...(data.interests !== undefined ? { interests: data.interests } : {}),
          ...(data.hostelBlock !== undefined ? { hostelBlock: data.hostelBlock } : {}),
          ...(data.guardianContact !== undefined ? { guardianContact: data.guardianContact } : {}),
        },
      });
    }

    if (existing.facultyProfile) {
      await tx.facultyProfile.update({
        where: { userId },
        data: {
          ...(data.officeRoom !== undefined ? { officeRoom: data.officeRoom } : {}),
          ...(data.specialization !== undefined ? { specialization: data.specialization } : {}),
        },
      });
    }
  });

  return getUserProfile(userId);
}

export async function listUserSessions(userId: string) {
  return prisma.refreshSession.findMany({
    where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      userAgent: true,
      ipAddress: true,
      createdAt: true,
      expiresAt: true,
    },
  });
}

export async function revokeUserSession(userId: string, sessionId: string) {
  const res = await prisma.refreshSession.updateMany({
    where: { id: sessionId, userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (res.count === 0) {
    throw new AppError(404, 'Active session not found', 'SESSION_NOT_FOUND');
  }
}

export async function deactivateSelfAccount(userId: string, ipAddress?: string) {
  await prisma.$transaction([
    prisma.user.update({
      where: { id: userId },
      data: { status: AccountStatus.DEACTIVATED },
    }),
    prisma.refreshSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ]);

  await recordAuditLog({
    actorId: userId,
    action: 'ACCOUNT_SELF_DEACTIVATED',
    entityType: 'User',
    entityId: userId,
    ipAddress,
  });
}
