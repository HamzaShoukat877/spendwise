import { z } from 'zod';
import { EXPENSE_STATUSES } from './expense-workflow';
import { ROLES } from './roles';

const email = z.string().trim().toLowerCase().email().max(254);
const password = z
  .string()
  .min(10, 'Use at least 10 characters')
  .max(128)
  .regex(/[a-zA-Z]/, 'Include a letter')
  .regex(/\d/, 'Include a number');

export const registerSchema = z.object({ name: z.string().trim().min(2).max(80), email, password });
export const loginSchema = z.object({ email, password: z.string().min(1).max(128) });

/** Top-level web routes. An organisation with one of these slugs would be unreachable at /<slug>. */
export const RESERVED_SLUGS = ['api', 'app', 'login', 'register', 'onboarding', 'invite', 'sitemap', 'robots', 'og'] as const;

export const createOrgSchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/, 'Use 3–40 lowercase letters, numbers or dashes')
    .refine((v) => !(RESERVED_SLUGS as readonly string[]).includes(v), 'That address is reserved, pick another'),
  currency: z.string().length(3).toUpperCase().default('USD'),
});

export const inviteSchema = z.object({ email, role: z.enum(ROLES).exclude(['OWNER']).default('MEMBER') });
export const acceptInviteSchema = z.object({ token: z.string().min(20).max(200) });
export const updateRoleSchema = z.object({ role: z.enum(ROLES) });

/**
 * Update schemas are built from the fields without defaults. Zod 4 fills in defaults even for
 * optional keys, so `createSchema.partial()` would turn a missing field into a reset on PATCH.
 */
const categoryFields = z.object({
  name: z.string().trim().min(2).max(60),
  maxAmount: z.string().regex(/^\d{1,9}(\.\d{1,2})?$/).nullable(),
  requiresReceipt: z.boolean(),
});
export const categorySchema = categoryFields.extend({
  maxAmount: categoryFields.shape.maxAmount.default(null),
  requiresReceipt: categoryFields.shape.requiresReceipt.default(false),
});
export const updateCategorySchema = categoryFields.partial().extend({ archived: z.boolean().optional() });

/** http(s) only: z.string().url() alone accepts javascript: URLs, which would be an XSS vector in links. */
const httpUrl = z
  .string()
  .url()
  .max(2048)
  .refine((u) => /^https?:\/\//i.test(u), 'Use an http or https link');

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');

const expenseFields = z.object({
  categoryId: z.string().uuid(),
  amount: z.string().regex(/^\d{1,9}(,\d{3})*(\.\d{1,2})?$/, 'Enter an amount like 125.50'),
  spentOn: isoDate,
  merchant: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500),
  receiptUrl: httpUrl.nullable(),
});
export const createExpenseSchema = expenseFields.extend({
  description: expenseFields.shape.description.default(''),
  receiptUrl: expenseFields.shape.receiptUrl.default(null),
});
export const updateExpenseSchema = expenseFields.partial();

export const rejectSchema = z.object({ reason: z.string().trim().min(3).max(500) });

export const listExpensesQuery = z.object({
  status: z.enum(EXPENSE_STATUSES).optional(),
  mine: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const monthlyReportQuery = z.object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use YYYY-MM') });

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type CreateOrgInput = z.infer<typeof createOrgSchema>;
export type InviteInput = z.infer<typeof inviteSchema>;
export type CategoryInput = z.infer<typeof categorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;
export type UpdateExpenseInput = z.infer<typeof updateExpenseSchema>;
export type ListExpensesQuery = z.infer<typeof listExpensesQuery>;
