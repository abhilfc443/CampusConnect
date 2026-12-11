import { AccountStatus, Role } from '@prisma/client';
import { z } from 'zod';

export const createUserSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  fullName: z.string().trim().min(2).max(100),
  role: z.nativeEnum(Role),
  phone: z.string().trim().max(30).optional(),
  password: z.string().min(8).optional(),
  // Student fields
  rollNumber: z.string().trim().min(2).max(30).optional(),
  departmentId: z.string().optional(),
  semesterId: z.string().optional(),
  enrollmentYear: z.coerce.number().int().min(2015).max(2035).optional(),
  hostelBlock: z.string().trim().max(50).optional(),
  // Faculty fields
  employeeId: z.string().trim().min(2).max(30).optional(),
  designation: z.string().trim().max(80).optional(),
  officeRoom: z.string().trim().max(50).optional(),
  specialization: z.string().trim().max(120).optional(),
});

export const updateUserSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  role: z.nativeEnum(Role).optional(),
  status: z.nativeEnum(AccountStatus).optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  departmentId: z.string().optional(),
  semesterId: z.string().optional(),
  designation: z.string().trim().max(80).optional(),
});

export const departmentSchema = z.object({
  code: z.string().trim().min(2).max(16).toUpperCase(),
  name: z.string().trim().min(3).max(120),
  description: z.string().trim().max(500).optional(),
  hodName: z.string().trim().max(100).optional(),
});

export const semesterSchema = z.object({
  code: z.string().trim().min(2).max(30).toUpperCase(),
  name: z.string().trim().min(3).max(100),
  number: z.coerce.number().int().min(1).max(12),
  startDate: z.string().datetime(),
  endDate: z.string().datetime(),
  isActive: z.boolean().optional(),
});

export const courseSchema = z.object({
  code: z.string().trim().min(2).max(20).toUpperCase(),
  name: z.string().trim().min(3).max(150),
  credits: z.coerce.number().int().min(1).max(10).default(3),
  description: z.string().trim().max(500).optional(),
  departmentId: z.string().min(1),
  semesterId: z.string().min(1),
});

export const timetableSlotSchema = z.object({
  courseId: z.string().min(1),
  facultyId: z.string().min(1),
  dayOfWeek: z.coerce.number().int().min(1).max(7),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM format'),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM format'),
  room: z.string().trim().min(1).max(50),
});

export const updateSettingSchema = z.object({
  key: z.string().trim().min(1).max(80),
  value: z.string().trim().max(500),
  description: z.string().trim().max(200).optional(),
});
