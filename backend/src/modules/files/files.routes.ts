import fs from 'fs';
import path from 'path';
import { Role } from '@prisma/client';
import { Router, Request, Response } from 'express';
import { prisma } from '../../config/prisma';
import { authenticate } from '../../middleware/auth';
import { UPLOAD_ROOT } from '../../middleware/upload';
import { AppError, asyncHandler } from '../../utils/AppError';

export const filesRouter = Router();

filesRouter.use(authenticate);

filesRouter.get(
  '/:filename',
  asyncHandler(async (req: Request, res: Response) => {
    const safeName = path.basename(req.params.filename);
    const fullPath = path.join(UPLOAD_ROOT, safeName);

    if (!fs.existsSync(fullPath)) {
      throw new AppError(404, 'File not found', 'FILE_NOT_FOUND');
    }

    const fileUrl = `/api/v1/files/${safeName}`;
    const user = req.user!;

    // Object-level authorization check for private complaint & submission files
    if (user.role !== Role.ADMIN) {
      const complaintMatch = await prisma.complaint.findFirst({
        where: { attachmentUrls: { has: fileUrl } },
      });
      if (complaintMatch) {
        const isAllowed =
          complaintMatch.studentId === user.id ||
          complaintMatch.assignedToId === user.id ||
          (user.role === Role.FACULTY &&
            user.departmentId &&
            complaintMatch.assignedDepartmentId === user.departmentId);
        if (!isAllowed) {
          throw new AppError(403, 'Not authorized to access this private complaint attachment', 'FORBIDDEN');
        }
      }

      const submissionMatch = await prisma.submission.findFirst({
        where: { attachmentUrl: fileUrl },
        include: { student: true, assignment: true },
      });
      if (submissionMatch) {
        const isStudentOwner = submissionMatch.student.userId === user.id;
        const isAssignedFaculty =
          user.role === Role.FACULTY &&
          user.facultyProfileId &&
          (await prisma.facultyAssignment.findUnique({
            where: {
              facultyId_courseId: {
                facultyId: user.facultyProfileId,
                courseId: submissionMatch.assignment.courseId,
              },
            },
          }));
        if (!isStudentOwner && !isAssignedFaculty) {
          throw new AppError(403, 'Not authorized to access this assignment submission file', 'FORBIDDEN');
        }
      }

      const msgMatch = await prisma.message.findFirst({
        where: { attachmentUrl: fileUrl },
      });
      if (msgMatch) {
        const member = await prisma.conversationMember.findUnique({
          where: {
            conversationId_userId: { conversationId: msgMatch.conversationId, userId: user.id },
          },
        });
        if (!member) {
          throw new AppError(403, 'Not authorized to access this conversation attachment', 'FORBIDDEN');
        }
      }
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.sendFile(fullPath);
  })
);
