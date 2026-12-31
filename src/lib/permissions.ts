import type {
  CrmModuleKey,
  EmployeePermissionMap,
  GlobalModuleAvailability,
  ModuleActionPermissions,
  PermissionAction,
} from '@/types';

export interface CrmModuleDefinition {
  key: CrmModuleKey;
  label: string;
  description: string;
  href: string;
  icon: string;
  allowedActions: readonly PermissionAction[];
  /** Modules marked adminOnly can never be delegated to Employees. */
  adminOnly?: boolean;
  /** Optional route aliases handled by the same module permission. */
  routeAliases?: readonly string[];
}

export const PERMISSION_ACTION_LABELS: Record<PermissionAction, string> = {
  view: 'View',
  create: 'Create',
  edit: 'Edit',
  delete: 'Delete',
};

/**
 * Single extensible registry of all CRM modules.
 * Adding a new module entry here automatically integrates it into:
 * - Settings -> Access & Security permission controls
 * - Employee Create / Edit permission editor
 * - Sidebar navigation visibility
 * - Route access guards and server/database lookups
 */
export const CRM_MODULE_REGISTRY: readonly CrmModuleDefinition[] = [
  {
    key: 'dashboard',
    label: 'Dashboard',
    description: 'Workspace summary metrics, charts, and recent activity feed.',
    href: '/',
    icon: 'LayoutDashboard',
    allowedActions: ['view'],
  },
  {
    key: 'leads',
    label: 'Leads',
    description: 'Manage assigned enquiries, follow-ups, Kanban stages, and confirmations.',
    href: '/leads',
    icon: 'UserPlus',
    allowedActions: ['view', 'create', 'edit', 'delete'],
  },
  {
    key: 'clients',
    label: 'Clients',
    description: 'Manage assigned client profiles, intake records, and journey progress.',
    href: '/clients',
    icon: 'Users',
    allowedActions: ['view', 'create', 'edit', 'delete'],
    routeAliases: ['/customers'],
  },
  {
    key: 'employees',
    label: 'Employees',
    description: 'Staff accounts, credentials, caseload reassignment, and permissions.',
    href: '/employees',
    icon: 'UserCheck',
    allowedActions: ['view', 'create', 'edit', 'delete'],
    adminOnly: true,
    routeAliases: ['/counsellors'],
  },
  // Temporarily disabled Quotations module registration
  // {
  //   key: 'quotations',
  //   label: 'Quotations',
  //   description: 'Create and update service fee proposals for assigned leads and clients.',
  //   href: '/quotations',
  //   icon: 'FileSpreadsheet',
  //   allowedActions: ['view', 'create', 'edit', 'delete'],
  // },
  {
    key: 'invoices',
    label: 'Invoices',
    description: 'View billing records and optionally create, edit, or delete assigned invoices.',
    href: '/invoices',
    icon: 'Receipt',
    allowedActions: ['view', 'create', 'edit', 'delete'],
  },
  {
    key: 'appointments',
    label: 'Appointments',
    description: 'Schedule, update, or remove consultations for assigned clients.',
    href: '/appointments',
    icon: 'CalendarDays',
    allowedActions: ['view', 'create', 'edit', 'delete'],
  },
  {
    key: 'reports',
    label: 'Reports',
    description: 'Pipeline analytics, conversion rates, and performance metrics.',
    href: '/reports',
    icon: 'BarChart3',
    allowedActions: ['view'],
  },
  {
    key: 'settings',
    label: 'Settings',
    description: 'Personal account profile (Admin settings remain Admin-only).',
    href: '/settings',
    icon: 'Settings',
    allowedActions: ['view', 'edit'],
  },
];

export const LEAD_MANAGE_ALL_KEY = 'leads_manage_all' as const;
export const LEAD_MANAGE_ALL_LABEL = 'Manage All Leads & Assign Employees';

export const EMPTY_ACTIONS: ModuleActionPermissions = {
  view: false,
  create: false,
  edit: false,
  delete: false,
};

/**
 * Default baseline permissions pre-selected when creating a new Employee.
 * Any future module added to CRM_MODULE_REGISTRY defaults to false (deny-by-default).
 */
export const DEFAULT_EMPLOYEE_PERMISSIONS: EmployeePermissionMap = {
  dashboard: { view: true, create: false, edit: false, delete: false },
  leads: { view: true, create: true, edit: true, delete: false },
  [LEAD_MANAGE_ALL_KEY]: { ...EMPTY_ACTIONS },
  clients: { view: true, create: true, edit: true, delete: false },
  employees: { ...EMPTY_ACTIONS },
  appointments: { view: true, create: true, edit: true, delete: false },
  quotations: { view: true, create: true, edit: true, delete: false },
  invoices: { view: true, create: false, edit: false, delete: false },
  reports: { ...EMPTY_ACTIONS },
  settings: { view: true, create: false, edit: true, delete: false },
};

export function buildDefaultGlobalModuleAvailability(): GlobalModuleAvailability {
  const map: GlobalModuleAvailability = {};
  for (const mod of CRM_MODULE_REGISTRY) {
    map[mod.key] = !mod.adminOnly;
  }
  return map;
}

export function normalizeGlobalModuleAvailability(
  raw?: Record<string, boolean> | null
): GlobalModuleAvailability {
  const result = buildDefaultGlobalModuleAvailability();
  for (const mod of CRM_MODULE_REGISTRY) {
    if (mod.adminOnly) {
      result[mod.key] = false;
    } else if (raw && typeof raw[mod.key] === 'boolean') {
      result[mod.key] = raw[mod.key];
    }
  }
  return result;
}

export function buildClearedEmployeePermissions(): EmployeePermissionMap {
  const map: EmployeePermissionMap = {};
  for (const mod of CRM_MODULE_REGISTRY) {
    map[mod.key] = { ...EMPTY_ACTIONS };
  }
  map[LEAD_MANAGE_ALL_KEY] = { ...EMPTY_ACTIONS };
  return map;
}

export function buildAllPermittedEmployeePermissions(
  globalAvailability?: GlobalModuleAvailability | null
): EmployeePermissionMap {
  const globalMap = normalizeGlobalModuleAvailability(globalAvailability);
  const map: EmployeePermissionMap = {};
  for (const mod of CRM_MODULE_REGISTRY) {
    if (mod.adminOnly || globalMap[mod.key] === false) {
      map[mod.key] = { ...EMPTY_ACTIONS };
      continue;
    }
    map[mod.key] = {
      view: mod.allowedActions.includes('view'),
      create: mod.allowedActions.includes('create'),
      edit: mod.allowedActions.includes('edit'),
      delete: mod.allowedActions.includes('delete'),
    };
  }
  map[LEAD_MANAGE_ALL_KEY] =
    globalMap.leads !== false
      ? { view: true, create: true, edit: true, delete: false }
      : { ...EMPTY_ACTIONS };
  return map;
}

export function normalizeEmployeePermissions(
  raw?: Partial<EmployeePermissionMap> | null,
  fallbackToBaseline = false
): EmployeePermissionMap {
  const result = buildClearedEmployeePermissions();
  const source = raw && Object.keys(raw).length > 0 ? raw : fallbackToBaseline ? DEFAULT_EMPLOYEE_PERMISSIONS : {};

  for (const mod of CRM_MODULE_REGISTRY) {
    if (mod.adminOnly) {
      result[mod.key] = { ...EMPTY_ACTIONS };
      continue;
    }
    const entry = source[mod.key];
    if (!entry) {
      result[mod.key] = { ...EMPTY_ACTIONS };
      continue;
    }
    const canView = Boolean(entry.view) && mod.allowedActions.includes('view');
    result[mod.key] = {
      view: canView,
      create: canView && Boolean(entry.create) && mod.allowedActions.includes('create'),
      edit: canView && Boolean(entry.edit) && mod.allowedActions.includes('edit'),
      delete: canView && Boolean(entry.delete) && mod.allowedActions.includes('delete'),
    };
  }

  const manageAllLeads = Boolean(source[LEAD_MANAGE_ALL_KEY]?.view);
  result[LEAD_MANAGE_ALL_KEY] = manageAllLeads
    ? { view: true, create: true, edit: true, delete: false }
    : { ...EMPTY_ACTIONS };

  if (manageAllLeads) {
    result.leads = {
      view: true,
      create: true,
      edit: true,
      delete: Boolean(result.leads?.delete),
    };
  }

  return result;
}

export function hasLeadManageAllPermission(
  perms?: Partial<EmployeePermissionMap> | null
): boolean {
  return Boolean(perms?.[LEAD_MANAGE_ALL_KEY]?.view);
}

export function findModuleForPath(pathname: string): CrmModuleDefinition | undefined {
  if (!pathname) return undefined;
  return CRM_MODULE_REGISTRY.find((mod) => {
    const routes = [mod.href, ...(mod.routeAliases ?? [])];
    return routes.some((route) =>
      route === '/' ? pathname === '/' : pathname === route || pathname.startsWith(`${route}/`)
    );
  });
}

/**
 * Normalizes any route (including route aliases and query-param views)
 * into a canonical module reset key so leaving one CRM module and returning
 * cleanly resets transient filters, search, sorting, view mode, and pagination.
 */
export function getModuleResetKey(pathname: string): string {
  if (!pathname) return '/';
  const matchedModule = findModuleForPath(pathname);
  if (matchedModule) return matchedModule.key;
  const [firstSegment] = pathname.split('/').filter(Boolean);
  return firstSegment ? `/${firstSegment}` : '/';
}

export function getAccessibleModuleKeys(
  perms: EmployeePermissionMap,
  globalAvailability?: GlobalModuleAvailability | null
): CrmModuleKey[] {
  const globalMap = normalizeGlobalModuleAvailability(globalAvailability);
  return CRM_MODULE_REGISTRY.filter(
    (mod) => !mod.adminOnly && globalMap[mod.key] !== false && Boolean(perms[mod.key]?.view)
  ).map((mod) => mod.key);
}

export function getModuleLabel(moduleKey: string): string {
  return CRM_MODULE_REGISTRY.find((m) => m.key === moduleKey)?.label ?? moduleKey;
}
