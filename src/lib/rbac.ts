import { Permission, RoleCode, SafeUser } from './types';

export const ROLE_LABELS: Record<RoleCode, string> = {
  owner: 'Owner / Super Admin',
  finance: 'Finance',
  pm: 'Project Manager',
  supervisor: 'Supervisor / Mandor',
  procurement: 'Procurement / Logistik',
  staff: 'Staff / Worker',
};

const ALL_PERMISSIONS: Permission[] = [
  'project:view_all',
  'project:create',
  'project:edit',
  'project:delete',
  'member:manage',
  'role:assign',
  'task:manage',
  'progress:update',
  'progress:view',
  'chat:access',
  'document:view',
  'document:upload',
  'document:manage_access',
  'finance:dashboard',
  'finance:income_manage',
  'finance:expense_manage',
  'finance:expense_verify',
  'finance:expense_approve',
  'finance:expense_request',
  'finance:invoice_manage',
  'finance:invoice_view',
  'finance:budget_manage',
  'finance:budget_view',
  'finance:payable_manage',
  'finance:cashflow_view',
  'finance:report_export',
  'finance:settings_manage',
  'owner:settings_manage',
  'audit:view',
];

export const ROLE_PERMISSIONS: Record<RoleCode, Permission[]> = {
  owner: ALL_PERMISSIONS,
  finance: [
    'project:view_all',
    'document:view',
    'document:upload',
    'finance:dashboard',
    'finance:income_manage',
    'finance:expense_manage',
    'finance:expense_verify',
    'finance:expense_approve',
    'finance:invoice_manage',
    'finance:invoice_view',
    'finance:budget_manage',
    'finance:budget_view',
    'finance:payable_manage',
    'finance:cashflow_view',
    'finance:report_export',
    'finance:settings_manage',
    'audit:view',
  ],
  pm: [
    'task:manage',
    'progress:update',
    'progress:view',
    'chat:access',
    'document:view',
    'document:upload',
    'finance:expense_request',
    'finance:invoice_view',
    'finance:budget_view',
  ],
  supervisor: [
    'task:manage',
    'progress:update',
    'progress:view',
    'chat:access',
    'document:view',
    'document:upload',
    'finance:expense_request',
    'finance:budget_view',
  ],
  procurement: [
    'progress:view',
    'chat:access',
    'document:view',
    'document:upload',
    'finance:expense_request',
    'finance:budget_view',
  ],
  staff: [
    'progress:update',
    'progress:view',
    'chat:access',
    'document:view',
    'document:upload',
    'finance:expense_request',
  ],
};

export function hasPermission(role: RoleCode, permission: Permission): boolean {
  if (role === 'owner') return true;
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function canAccessInterface(
  user: SafeUser,
  iface: 'mobile' | 'finance'
): boolean {
  if (user.role === 'owner') return true;
  if (iface === 'finance') return user.canAccessWebFinance && user.role === 'finance';
  return user.canAccessMobile && user.role !== 'finance';
}
