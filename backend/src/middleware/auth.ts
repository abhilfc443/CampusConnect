import { NextFunction, Request, Response } from 'express';
import { AccountStatus, Role } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/AppError';
import { AccessTokenPayload, verifyAccessToken } from '../utils/crypto';

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: Role;
  fullName: string;
  studentProfileId?: string;
  facultyProfileId?: string;
  departmentId?: string;
  semesterId?: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  if (typeof req.cookies?.cc_access_token === 'string' && req.cookies.cc_access_token) {
    return req.cookies.cc_access_token;
  }
  return null;
}

export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      return next(new AppError(401, 'Authentication required', 'UNAUTHORIZED'));
    }

    let payload: AccessTokenPayload;
    try {
      payload = verifyAccessToken(token);
    } catch {
      return next(new AppError(401, 'Invalid or expired access token', 'TOKEN_INVALID'));
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        email: true,
        role: true,
        status: true,
        fullName: true,
        studentProfile: { select: { id: true, departmentId: true, semesterId: true } },
        facultyProfile: { select: { id: true, departmentId: true } },
      },
    });

    if (!user) {
      return next(new AppError(401, 'User account not found', 'UNAUTHORIZED'));
    }

    if (user.status !== AccountStatus.ACTIVE) {
      return next(new AppError(403, 'Account is not active', 'ACCOUNT_INACTIVE'));
    }

    req.user = {
      id: user.id,
      email: user.email,
      role: user.role,
      fullName: user.fullName,
      studentProfileId: user.studentProfile?.id,
      facultyProfileId: user.facultyProfile?.id,
      departmentId: user.studentProfile?.departmentId ?? user.facultyProfile?.departmentId,
      semesterId: user.studentProfile?.semesterId,
    };

    return next();
  } catch (err) {
    return next(err);
  }
}

export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new AppError(401, 'Authentication required', 'UNAUTHORIZED'));
    }
    if (!roles.includes(req.user.role)) {
      return next(new AppError(403, 'Insufficient permissions for this resource', 'FORBIDDEN'));
    }
    return next();
  };
}
