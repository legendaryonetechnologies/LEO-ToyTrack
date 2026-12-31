import type { ModuleKey, PermissionAction, RoleId } from '../types/domain';

export interface RoleMeta {
  id: RoleId;
  label: string;
  shortLabel: string;
  description: string;
  defaultActorName: string;
  badgeClass: string;
}

export const ROLE_METAS: RoleMeta[] = [
  {
    id: 'super_admin',
    label: 'Super Admin (Demo)',
    shortLabel: 'Super Admin',
    description: 'Full access across all branches, settings, audit logs, and role rules.',
    defaultActorName: 'Karthik Sundaram',
    badgeClass: 'bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-200',
  },
  {
    id: 'business_admin',
    label: 'Business Admin (Demo)',
    shortLabel: 'Business Admin',
    description: 'Manages catalogue, members, rentals, billing, reports, and operational settings.',
    defaultActorName: 'Priya Venkatesh',
    badgeClass: 'bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-200',
  },
  {
    id: 'owner',
    label: 'Toy Store Owner (Demo)',
    shortLabel: 'Owner',
    description: 'Oversees branch performance, billing, approvals, purchases, and reports.',
    defaultActorName: 'Meenakshi Rajagopal',
    badgeClass: 'bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-200',
  },
  {
    id: 'counter_clerk',
    label: 'Counter Clerk (Demo)',
    shortLabel: 'Counter Clerk',
    description: 'Handles reservations, checkouts, return intake, POS sales, and member drafts.',
    defaultActorName: 'Arun Prakash',
    badgeClass: 'bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-200',
  },
  {
    id: 'membership_coordinator',
    label: 'Membership Coordinator (Demo)',
    shortLabel: 'Member Coord.',
    description: 'Manages adult member profiles, subscription plans, credit ledgers, and renewals.',
    defaultActorName: 'Divya Krishnan',
    badgeClass: 'bg-teal-100 text-teal-800 dark:bg-teal-900/50 dark:text-teal-200',
  },
  {
    id: 'stock_clerk',
    label: 'Stock Clerk (Demo)',
    shortLabel: 'Stock Clerk',
    description: 'Maintains SKUs, asset copies, purchase receipts, stock movements, and discrepancies.',
    defaultActorName: 'Senthil Murugan',
    badgeClass: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/50 dark:text-indigo-200',
  },
  {
    id: 'reviewer',
    label: 'Reviewer (Demo)',
    shortLabel: 'Reviewer',
    description: 'Performs return condition reviews, holds/releases assets, and approves return fees.',
    defaultActorName: 'Lakshmi Narayanan',
    badgeClass: 'bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-200',
  },
  {
    id: 'employee',
    label: 'Employee (Demo)',
    shortLabel: 'Employee',
    description: 'Read-only operational view with basic counter lookup.',
    defaultActorName: 'Vignesh Babu',
    badgeClass: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200',
  },
];

type ModulePermissions = Partial<Record<ModuleKey, PermissionAction[]>>;

const ALL: PermissionAction[] = [
  'view',
  'create',
  'edit',
  'approve',
  'review',
  'archive',
  'export',
  'configure',
];

export const PERMISSIONS_MATRIX: Record<RoleId, ModulePermissions> = {
  super_admin: {
    dashboard: ALL,
    catalogue: ALL,
    members: ALL,
    rentals: ALL,
    returns: ALL,
    retail: ALL,
    billing: ALL,
    reports: ALL,
    communications: ALL,
    assistant: ALL,
    settings: ALL,
  },
  business_admin: {
    dashboard: ['view', 'export'],
    catalogue: ['view', 'create', 'edit', 'archive', 'export'],
    members: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    rentals: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    returns: ['view', 'create', 'edit', 'review', 'approve', 'export'],
    retail: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    billing: ['view', 'create', 'edit', 'approve', 'export'],
    reports: ['view', 'export'],
    communications: ['view', 'create', 'edit', 'export'],
    assistant: ['view'],
    settings: ['view', 'edit', 'configure'],
  },
  owner: {
    dashboard: ['view', 'export'],
    catalogue: ['view', 'create', 'edit', 'archive', 'export'],
    members: ['view', 'create', 'edit', 'approve', 'export'],
    rentals: ['view', 'create', 'edit', 'approve', 'export'],
    returns: ['view', 'review', 'approve', 'export'],
    retail: ['view', 'create', 'edit', 'approve', 'export'],
    billing: ['view', 'create', 'edit', 'approve', 'export'],
    reports: ['view', 'export'],
    communications: ['view', 'create', 'export'],
    assistant: ['view'],
    settings: ['view', 'edit'],
  },
  counter_clerk: {
    dashboard: ['view'],
    catalogue: ['view'],
    members: ['view', 'create'],
    rentals: ['view', 'create', 'edit'],
    returns: ['view', 'create'],
    retail: ['view', 'create'],
    billing: ['view', 'create'],
    reports: ['view'],
    communications: ['view', 'create'],
    assistant: ['view'],
  },
  membership_coordinator: {
    dashboard: ['view'],
    catalogue: ['view'],
    members: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    rentals: ['view', 'create'],
    returns: ['view'],
    billing: ['view', 'create', 'edit', 'export'],
    reports: ['view', 'export'],
    communications: ['view', 'create', 'edit'],
    assistant: ['view'],
  },
  stock_clerk: {
    dashboard: ['view'],
    catalogue: ['view', 'create', 'edit', 'archive', 'export'],
    rentals: ['view'],
    returns: ['view'],
    retail: ['view', 'create', 'edit', 'export'],
    billing: ['view'],
    reports: ['view', 'export'],
    assistant: ['view'],
  },
  reviewer: {
    dashboard: ['view'],
    catalogue: ['view'],
    members: ['view'],
    rentals: ['view'],
    returns: ['view', 'create', 'edit', 'review', 'approve', 'export'],
    billing: ['view', 'create'],
    reports: ['view', 'export'],
    communications: ['view', 'create'],
    assistant: ['view'],
  },
  employee: {
    dashboard: ['view'],
    catalogue: ['view'],
    members: ['view'],
    rentals: ['view'],
    returns: ['view'],
    retail: ['view'],
    reports: ['view'],
    assistant: ['view'],
  },
};

export function hasPermission(role: RoleId, module: ModuleKey, action: PermissionAction): boolean {
  const allowed = PERMISSIONS_MATRIX[role]?.[module];
  if (!allowed) return false;
  return allowed.includes(action);
}

export function getRoleMeta(role: RoleId): RoleMeta {
  return ROLE_METAS.find((r) => r.id === role) ?? ROLE_METAS[0];
}
