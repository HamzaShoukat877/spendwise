import type { ExpenseAction, ExpenseStatus, Permission, Role } from '@spendwise/domain';

export interface Me {
  id: string;
  email: string;
  name: string;
  memberships: { role: Role; org: { id: string; name: string; slug: string } }[];
}

export interface Org {
  id: string;
  name: string;
  slug: string;
  currency: string;
  role: Role;
  permissions: Permission[];
  _count: { memberships: number };
}

export interface Category {
  id: string;
  name: string;
  maxAmountMinor: number | null;
  requiresReceipt: boolean;
}

export interface Expense {
  id: string;
  amountMinor: number;
  currency: string;
  merchant: string;
  description: string;
  spentOn: string;
  receiptUrl: string | null;
  status: ExpenseStatus;
  needsElevatedApproval: boolean;
  rejectionReason: string | null;
  submittedAt: string | null;
  decidedAt: string | null;
  category: { id: string; name: string };
  submitter: { id: string; name: string };
  decidedBy: { id: string; name: string } | null;
  actions: ExpenseAction[];
  editable: boolean;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface Member {
  role: Role;
  createdAt: string;
  user: { id: string; name: string; email: string };
}

export interface AuditItem {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  actorName: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface MonthlyReport {
  month: string;
  totalMinor: number;
  byCategory: { categoryId: string; name: string; count: number; totalMinor: number }[];
  byStatus: { status: ExpenseStatus; count: number; totalMinor: number }[];
}
