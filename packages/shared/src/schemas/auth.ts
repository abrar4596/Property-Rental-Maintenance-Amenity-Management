import { z } from 'zod';
import { ROLES } from '../constants/index.js';

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

export const registerSchema = z
  .object({
    email: z.string().trim().email('Valid email is required').toLowerCase(),
    password: z.string().min(8, 'Password must be at least 8 characters').max(128),
    confirmPassword: z.string().min(1, 'Please confirm your password'),
    token: z.string().min(1, 'Invite token is required').optional(),
  })
  .superRefine((data, ctx) => {
    if (data.password !== data.confirmPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['confirmPassword'],
        message: 'Passwords do not match',
      });
    }
  });

export const googleAuthSchema = z.object({
  idToken: z.string().min(1, 'Google ID token is required'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Valid email is required').toLowerCase(),
});

export const resetPasswordSchema = z
  .object({
    token: z.string().min(1, 'Reset token is required'),
    newPassword: z.string().min(8, 'Password must be at least 8 characters').max(128),
    confirmPassword: z.string().min(1, 'Please confirm your password'),
  })
  .superRefine((data, ctx) => {
    if (data.newPassword !== data.confirmPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['confirmPassword'],
        message: 'Passwords do not match',
      });
    }
  })
  .transform(({ confirmPassword: _stripped, ...rest }) => rest);

export const createInviteSchema = z
  .object({
    email: z.string().trim().email('Valid email is required').toLowerCase(),
    role: z.enum([ROLES.TENANT, ROLES.STAFF, ROLES.MANAGER]),
    propertyId: z.string().optional(),
    unitId: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if ((data.role === ROLES.TENANT || data.role === ROLES.STAFF) && !data.propertyId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['propertyId'],
        message: 'propertyId is required for TENANT and STAFF invites',
      });
    }
    if (data.role === ROLES.TENANT && !data.unitId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['unitId'],
        message: 'unitId is required for TENANT invites',
      });
    }
  });

export const acceptInviteSchema = z
  .object({
    token: z.string().min(1, 'Invite token is required'),
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
    password: z.string().min(8, 'Password must be at least 8 characters').max(128),
    confirmPassword: z.string().min(1, 'Please confirm your password'),
  })
  .superRefine((data, ctx) => {
    if (data.password !== data.confirmPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['confirmPassword'],
        message: 'Passwords do not match',
      });
    }
  });

export const listInvitesQuerySchema = z.object({
  propertyId: z.string().optional(),
  status: z.enum(['PENDING', 'ACCEPTED', 'REVOKED']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type GoogleAuthInput = z.infer<typeof googleAuthSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type CreateInviteInput = z.infer<typeof createInviteSchema>;
export type AcceptInviteInput = z.infer<typeof acceptInviteSchema>;
export type ListInvitesQuery = z.infer<typeof listInvitesQuerySchema>;
