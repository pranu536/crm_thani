import type {
  ActivityItem,
  Appointment,
  AssignmentHistoryEntry,
  AuthSession,
  Counsellor,
  CrmModuleKey,
  Customer,
  EmployeePermissionMap,
  FollowUp,
  GlobalModuleAvailability,
  Invoice,
  Lead,
  PermissionAction,
  Quotation,
} from '@/types';
import {
  CRM_MODULE_REGISTRY,
  DEFAULT_EMPLOYEE_PERMISSIONS,
  buildAllPermittedEmployeePermissions,
  buildDefaultGlobalModuleAvailability,
  findModuleForPath,
  hasLeadManageAllPermission,
  normalizeEmployeePermissions,
  normalizeGlobalModuleAvailability,
} from '@/lib/permissions';

export interface RolePermissions {
  isAdmin: boolean;
  isEmployee: boolean;
  isCounsellor: boolean;
  modulePermissions: EmployeePermissionMap;
  globalModuleAvailability: GlobalModuleAvailability;
  can: (moduleKey: CrmModuleKey, action: PermissionAction) => boolean;
  canView: (moduleKey: CrmModuleKey) => boolean;
  canCreate: (moduleKey: CrmModuleKey) => boolean;
  canEdit: (moduleKey: CrmModuleKey) => boolean;
  canDelete: (moduleKey: CrmModuleKey) => boolean;
  canManageCounsellors: boolean;
  canReassignRecords: boolean;
  canManageAllLeads: boolean;
  canAssignLeads: boolean;
  canManageInvoices: boolean;
  canConvertQuotationToInvoice: boolean;
  canAccessReports: boolean;
  canAccessAdminSettings: boolean;
  canDeleteRecords: boolean;
}

export const ADMIN_ONLY_ROUTES = CRM_MODULE_REGISTRY.filter((m) => m.adminOnly).flatMap((m) => [
  m.href,
  ...(m.routeAliases ?? []),
]);

export function getRolePermissions(
  session: AuthSession,
  employeePermissions?: EmployeePermissionMap | null,
  globalAvailability?: GlobalModuleAvailability | null
): RolePermissions {
  const isAdmin = session.authenticated && session.role === 'Admin';
  const isEmployee =
    session.authenticated && session.role === 'Employee' && Boolean(session.counsellorId);

  const normalizedGlobal = normalizeGlobalModuleAvailability(
    globalAvailability ?? buildDefaultGlobalModuleAvailability()
  );

  const modulePermissions: EmployeePermissionMap = isAdmin
    ? buildAllPermittedEmployeePermissions(null)
    : isEmployee
      ? normalizeEmployeePermissions(employeePermissions ?? DEFAULT_EMPLOYEE_PERMISSIONS, false)
      : normalizeEmployeePermissions({}, false);

  const canManageAllLeads =
    isAdmin ||
    (isEmployee &&
      normalizedGlobal.leads !== false &&
      hasLeadManageAllPermission(modulePermissions));

  const can = (moduleKey: CrmModuleKey, action: PermissionAction): boolean => {
    if (!session.authenticated) return false;
    if (isAdmin) return true;
    if (!isEmployee) return false;

    const modDef = CRM_MODULE_REGISTRY.find((m) => m.key === moduleKey);
    if (modDef?.adminOnly) return false;
    if (normalizedGlobal[moduleKey] === false) return false;

    if (
      moduleKey === 'leads' &&
      canManageAllLeads &&
      (action === 'view' || action === 'create' || action === 'edit')
    ) {
      return true;
    }

    const entry = modulePermissions[moduleKey];
    if (!entry || !entry.view) return false;
    if (action === 'view') return entry.view;
    return Boolean(entry[action]);
  };

  return {
    isAdmin,
    isEmployee,
    isCounsellor: isEmployee,
    modulePermissions,
    globalModuleAvailability: normalizedGlobal,
    can,
    canView: (m) => can(m, 'view'),
    canCreate: (m) => can(m, 'create'),
    canEdit: (m) => can(m, 'edit'),
    canDelete: (m) => can(m, 'delete'),
    canManageCounsellors: isAdmin,
    canReassignRecords: isAdmin,
    canManageAllLeads,
    canAssignLeads: isAdmin || canManageAllLeads,
    canManageInvoices: isAdmin || can('invoices', 'create') || can('invoices', 'edit'),
    canConvertQuotationToInvoice:
      isAdmin || (can('quotations', 'view') && can('invoices', 'create')),
    canAccessReports: isAdmin || can('reports', 'view'),
    canAccessAdminSettings: isAdmin,
    canDeleteRecords: isAdmin,
  };
}

export function isRouteAllowed(
  pathname: string,
  session: AuthSession,
  employeePermissions?: EmployeePermissionMap | null,
  globalAvailability?: GlobalModuleAvailability | null
): boolean {
  if (!session.authenticated) return pathname === '/login';
  if (session.role === 'Admin') return true;
  const mod = findModuleForPath(pathname);
  if (!mod) return true;
  const perms = getRolePermissions(session, employeePermissions, globalAvailability);
  return perms.canView(mod.key);
}

export function getFirstAllowedRoute(perms: RolePermissions): string | null {
  if (perms.isAdmin) return '/';
  const first = CRM_MODULE_REGISTRY.find((mod) => perms.canView(mod.key));
  return first?.href ?? null;
}

export function isCounsellorAccountActive(counsellor: Counsellor | undefined): boolean {
  if (!counsellor) return false;
  if (counsellor.status === 'Inactive') return false;
  if (counsellor.account && !counsellor.account.enabled) return false;
  return true;
}

export function canAccessLead(
  lead: Lead,
  session: AuthSession,
  rolePermissions?: RolePermissions
): boolean {
  if (!session.authenticated) return false;
  if (session.role === 'Admin' || rolePermissions?.canManageAllLeads) return true;
  return Boolean(session.counsellorId) && lead.assignedCounsellorId === session.counsellorId;
}

export function canAccessCustomer(customer: Customer, session: AuthSession): boolean {
  if (!session.authenticated) return false;
  if (session.role === 'Admin') return true;
  return Boolean(session.counsellorId) && customer.assignedCounsellorId === session.counsellorId;
}

export function canAccessQuotation(
  quotation: Quotation,
  leads: Lead[],
  customers: Customer[],
  session: AuthSession
): boolean {
  if (!session.authenticated) return false;
  if (session.role === 'Admin') return true;
  const counsellorId = session.counsellorId;
  if (!counsellorId) return false;

  if (quotation.subjectType === 'Customer') {
    const customer = customers.find((c) => c.id === quotation.subjectId);
    return customer?.assignedCounsellorId === counsellorId;
  }

  const lead = leads.find((l) => l.id === quotation.subjectId);
  if (lead?.convertedCustomerId) {
    const convertedCustomer = customers.find((c) => c.id === lead.convertedCustomerId);
    if (convertedCustomer) return convertedCustomer.assignedCounsellorId === counsellorId;
  }
  return lead?.assignedCounsellorId === counsellorId;
}

export function canAccessInvoice(
  invoice: Invoice,
  customers: Customer[],
  leads: Lead[],
  quotations: Quotation[],
  session: AuthSession
): boolean {
  if (!session.authenticated) return false;
  if (session.role === 'Admin') return true;
  const counsellorId = session.counsellorId;
  if (!counsellorId) return false;

  const customer = customers.find((c) => c.id === invoice.customerId);
  if (customer) return customer.assignedCounsellorId === counsellorId;

  const lead = leads.find((l) => l.id === invoice.customerId);
  if (lead) return lead.assignedCounsellorId === counsellorId;

  if (invoice.sourceQuotationId) {
    const quotation = quotations.find((q) => q.id === invoice.sourceQuotationId);
    if (quotation) return canAccessQuotation(quotation, leads, customers, session);
  }
  return false;
}

export function canAccessAppointment(
  appointment: Appointment,
  customers: Customer[],
  session: AuthSession
): boolean {
  if (!session.authenticated) return false;
  if (session.role === 'Admin') return true;
  const counsellorId = session.counsellorId;
  if (!counsellorId) return false;

  // When linked to an existing client, client ownership dictates access after reassignment
  const customer = customers.find((c) => c.id === appointment.customerId);
  if (customer) return customer.assignedCounsellorId === counsellorId;
  return appointment.counsellorId === counsellorId;
}

export function canAccessFollowUp(
  followUp: FollowUp,
  leads: Lead[],
  customers: Customer[],
  session: AuthSession
): boolean {
  if (!session.authenticated) return false;
  if (session.role === 'Admin') return true;
  const counsellorId = session.counsellorId;
  if (!counsellorId) return false;

  if (followUp.subjectType === 'Customer') {
    const customer = customers.find((c) => c.id === followUp.subjectId);
    if (customer) return customer.assignedCounsellorId === counsellorId;
  } else {
    const lead = leads.find((l) => l.id === (followUp.leadId ?? followUp.subjectId));
    if (lead?.convertedCustomerId) {
      const convertedCustomer = customers.find((c) => c.id === lead.convertedCustomerId);
      if (convertedCustomer) return convertedCustomer.assignedCounsellorId === counsellorId;
    }
    if (lead) return lead.assignedCounsellorId === counsellorId;
  }

  return followUp.assignedCounsellorId === counsellorId;
}

export function scopeActivitiesForSession(
  activities: ActivityItem[],
  visibleEntityIds: Set<string>,
  session: AuthSession
): ActivityItem[] {
  if (!session.authenticated) return [];
  if (session.role === 'Admin') return activities;
  return activities.filter((act) => visibleEntityIds.has(act.entityId));
}

export function createAssignmentHistoryEntry(params: {
  previousCounsellorId: string;
  previousCounsellorName: string;
  newCounsellorId: string;
  newCounsellorName: string;
  assignedBy: string;
  note?: string;
}): AssignmentHistoryEntry {
  return {
    id: `asg-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    previousCounsellorId: params.previousCounsellorId,
    previousCounsellorName: params.previousCounsellorName,
    newCounsellorId: params.newCounsellorId,
    newCounsellorName: params.newCounsellorName,
    assignedBy: params.assignedBy,
    timestamp: new Date().toISOString().slice(0, 10),
    note: params.note,
  };
}
