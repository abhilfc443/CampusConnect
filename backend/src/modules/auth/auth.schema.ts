import { z } from 'zod';

const strongPassword = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password is too long')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least one number');

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email address is required').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

export const activateAccountSchema = z.object({
  token: z.string().min(16, 'Valid activation token is required'),
  password: strongPassword,
  fullName: z.string().trim().min(2).max(100).optional(),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Valid email address is required').toLowerCase(),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(16, 'Valid reset token is required'),
  password: strongPassword,
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: strongPassword,
});

export const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  bio: z.string().trim().max(500).nullable().optional(),
  interests: z.array(z.string().trim().min(1).max(40)).max(15).optional(),
  hostelBlock: z.string().trim().max(50).nullable().optional(),
  guardianContact: z.string().trim().max(50).nullable().optional(),
  officeRoom: z.string().trim().max(50).nullable().optional(),
  specialization: z.string().trim().max(120).nullable().optional(),
  notificationPrefs: z
    .object({
      announcements: z.boolean().optional(),
      assignments: z.boolean().optional(),
      events: z.boolean().optional(),
      complaints: z.boolean().optional(),
      messages: z.boolean().optional(),
      system: z.boolean().optional(),
    })
    .optional(),
});
