import type {
  ActivityItem,
  AppSettings,
  Appointment,
  AssignmentHistoryEntry,
  Counsellor,
  Customer,
  EmployeePermissionMap,
  FollowUp,
  GlobalModuleAvailability,
  ImmigrationServiceCategory,
  Invoice,
  InvoicePaymentRecord,
  Lead,
  Quotation,
  ServiceSpecificDetails,
  WorkspaceRole,
} from '@/types';
import { defaultSettings } from '@/data/mock-analytics';
import {
  normalizeEmployeePermissions,
  normalizeGlobalModuleAvailability,
} from '@/lib/permissions';
import { getInitials } from '@/lib/utils';

function normalizeServiceCategory(val: string | null | undefined): ImmigrationServiceCategory | undefined {
  if (!val) return undefined;
  if (val === 'Language Coaching') return 'Coaching and Training';
  return val as ImmigrationServiceCategory;
}

// Database row types (snake_case matching Supabase Postgres columns)
export interface DbProfileRow {
  id: string;
  full_name: string;
  email: string;
  role: 'Admin' | 'Employee' | 'Counsellor';
  is_active: boolean;
  theme_preference: 'light' | 'dark';
  read_notification_ids?: string[] | null;
}

export interface DbCounsellorRow {
  id: string;
  user_id: string | null;
  account_id: string | null;
  name: string;
  email: string;
  login_email: string | null;
  phone: string;
  specialization: string;
  status: 'Active' | 'On Leave' | 'Inactive';
  avatar_initials: string;
  joined_date: string;
  created_at?: string | null;
  target_conversions: number;
  account_enabled: boolean;
  last_login_at: string | null;
  deactivated_at: string | null;
}

export interface DbCrmModuleAccessRow {
  module_key: string;
  employee_enabled: boolean;
}

export interface DbEmployeePermissionRow {
  counsellor_id: string;
  module_key: string;
  can_view: boolean;
  can_create: boolean;
  can_edit: boolean;
  can_delete: boolean;
}

export interface DbLeadRow {
  id: string;
  full_name: string;
  email: string | null;
  phone: string;
  current_city: string | null;
  age?: number | null;
  experience_level?: string | null;
  highest_qualification?: string | null;
  interested_destination: string;
  interested_visa_type: string;
  service_category: string | null;
  service_subcategory?: string | null;
  service_details?: ServiceSpecificDetails | null;
  source: string | null;
  referral_name?: string | null;
  partner_agency_name?: string | null;
  assigned_counsellor_id: string | null;
  stage: string;
  status: string | null;
  notes: string | null;
  negotiation_notes: string | null;
  created_date: string | null;
  last_contact_date: string | null;
  next_follow_up_at: string | null;
  next_follow_up_time?: string | null;
  last_follow_up_at?: string | null;
  last_remark?: string | null;
  lost_reason: string | null;
  lost_reason_notes: string | null;
  lost_at: string | null;
  converted_client_id: string | null;
  converted_at: string | null;
  created_at?: string;
  updated_at: string;
}

export interface DbClientRow {
  id: string;
  client_code: string;
  source_lead_id: string | null;
  full_name: string;
  email: string | null;
  phone: string;
  date_of_birth: string | null;
  age?: number | null;
  experience_level?: string | null;
  highest_qualification?: string | null;
  nationality: string | null;
  passport_number: string | null;
  current_city: string | null;
  interested_destination: string;
  visa_category: string;
  service_category: string | null;
  service_subcategory?: string | null;
  service_details?: ServiceSpecificDetails | null;
  journey_step: string | null;
  assigned_counsellor_id: string | null;
  status: string | null;
  joined_date: string;
  notes: string | null;
}

export interface DbFollowUpRow {
  id: string;
  subject_type: 'Lead' | 'Customer';
  lead_id: string | null;
  client_id: string | null;
  subject_name: string;
  assigned_counsellor_id: string | null;
  follow_up_date: string;
  follow_up_time: string | null;
  type: string;
  notes: string;
  outcome?: string | null;
  previous_stage?: string | null;
  new_stage?: string | null;
  next_follow_up_date?: string | null;
  next_follow_up_time?: string | null;
  status: string;
  completed_at: string | null;
  created_at?: string;
}

export interface DbAppointmentRow {
  id: string;
  client_id: string;
  counsellor_id: string;
  appointment_date: string;
  appointment_time: string;
  type: string;
  location_or_link: string;
  status: string;
  notes: string;
}

export interface DbQuotationRow {
  id: string;
  quotation_number: string;
  subject_type: 'Lead' | 'Customer';
  lead_id: string | null;
  client_id: string | null;
  subject_name: string;
  subject_email: string | null;
  subject_phone: string | null;
  destination_country: string;
  visa_category: string;
  service_category: string;
  service_description: string;
  consultancy_fee: number;
  additional_charges: number;
  discount: number;
  total_amount: number;
  created_date: string;
  expiry_date: string;
  status: string;
  notes: string;
  converted_invoice_id: string | null;
  converted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface DbInvoiceRow {
  id: string;
  invoice_number: string;
  client_id: string;
  source_quotation_id: string | null;
  service_category: string | null;
  service_description: string;
  invoice_date: string;
  due_date: string;
  total_amount: number;
  amount_paid: number;
  balance_due: number;
  status: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface DbInvoicePaymentRow {
  id: string;
  invoice_id: string;
  amount: number;
  payment_date: string;
  method: string;
  reference: string | null;
  notes: string | null;
}

export interface DbAssignmentHistoryRow {
  id: string;
  entity_type: 'lead' | 'client';
  lead_id: string | null;
  client_id: string | null;
  previous_counsellor_id: string | null;
  previous_counsellor_name: string;
  new_counsellor_id: string | null;
  new_counsellor_name: string;
  assigned_by_name: string;
  note: string | null;
  created_at: string;
}

export interface DbActivityLogRow {
  id: string;
  entity_type: 'lead' | 'customer' | 'quotation' | 'invoice' | 'appointment' | 'counsellor';
  entity_id: string;
  title: string;
  description: string;
  actor_name: string;
  activity_type?: string | null;
  previous_value?: string | null;
  new_value?: string | null;
  created_at: string;
}

export function mapCounsellor(
  row: DbCounsellorRow,
  permissions?: EmployeePermissionMap
): Counsellor {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    specialization: row.specialization,
    status: row.status,
    avatarInitials: row.avatar_initials || getInitials(row.name) || 'CN',
    joinedDate: row.joined_date,
    createdAt: row.created_at ?? undefined,
    targetConversions: row.target_conversions,
    ...(permissions ? { permissions } : {}),
    account:
      row.user_id || row.login_email || row.account_id
        ? {
            accountId: row.account_id || row.id,
            loginEmail: row.login_email || row.email,
            password: '', // Never returned or stored on client for Supabase Auth
            enabled: row.account_enabled,
            createdAt: row.joined_date,
            lastLoginAt: row.last_login_at ?? undefined,
            deactivatedAt: row.deactivated_at ?? undefined,
          }
        : undefined,
  };
}

export function mapModuleAccessRows(rows: DbCrmModuleAccessRow[]): GlobalModuleAvailability {
  const raw: Record<string, boolean> = {};
  for (const r of rows) {
    raw[r.module_key] = r.employee_enabled;
  }
  return normalizeGlobalModuleAvailability(raw);
}

export function mapEmployeePermissionRows(
  rows: DbEmployeePermissionRow[]
): Record<string, EmployeePermissionMap> {
  const grouped = new Map<string, Partial<EmployeePermissionMap>>();
  for (const r of rows) {
    const existing = grouped.get(r.counsellor_id) ?? {};
    existing[r.module_key] = {
      view: r.can_view,
      create: r.can_create,
      edit: r.can_edit,
      delete: r.can_delete,
    };
    grouped.set(r.counsellor_id, existing);
  }
  const result: Record<string, EmployeePermissionMap> = {};
  for (const [counsellorId, rawMap] of grouped.entries()) {
    result[counsellorId] = normalizeEmployeePermissions(rawMap, false);
  }
  return result;
}

export function mapAssignmentHistory(row: DbAssignmentHistoryRow): AssignmentHistoryEntry {
  return {
    id: row.id,
    previousCounsellorId: row.previous_counsellor_id ?? '',
    previousCounsellorName: row.previous_counsellor_name,
    newCounsellorId: row.new_counsellor_id ?? '',
    newCounsellorName: row.new_counsellor_name,
    assignedBy: row.assigned_by_name,
    timestamp: row.created_at.slice(0, 10),
    note: row.note ?? undefined,
  };
}

export function mapLead(
  row: DbLeadRow,
  historyByLeadId: Map<string, AssignmentHistoryEntry[]>
): Lead {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email ?? '',
    phone: row.phone,
    currentCity: row.current_city ?? '',
    age: row.age ?? undefined,
    experienceLevel: row.experience_level ?? undefined,
    highestQualification: row.highest_qualification ?? undefined,
    interestedDestination: row.interested_destination,
    interestedVisaType: row.interested_visa_type,
    serviceCategory: normalizeServiceCategory(row.service_category),
    serviceSubcategory: row.service_subcategory ?? undefined,
    serviceDetails: row.service_details ?? undefined,
    source: (row.source as Lead['source']) ?? undefined,
    referralName: row.referral_name ?? undefined,
    partnerAgencyName: row.partner_agency_name ?? undefined,
    assignedCounsellorId: row.assigned_counsellor_id ?? '',
    stage: row.stage as Lead['stage'],
    status: (row.status as Lead['status']) ?? 'New',
    notes: row.notes ?? '',
    negotiationNotes: row.negotiation_notes ?? undefined,
    createdDate: row.created_date ?? row.created_at?.slice(0, 10) ?? '',
    createdAt: row.created_at ?? undefined,
    updatedAt: row.updated_at.slice(0, 10),
    lastContactDate: row.last_contact_date ?? undefined,
    lastFollowUpAt: row.last_follow_up_at ?? undefined,
    lastRemark: row.last_remark ?? undefined,
    nextFollowUpAt: row.next_follow_up_at ?? undefined,
    nextFollowUpTime: row.next_follow_up_time ?? undefined,
    lostReason: (row.lost_reason as Lead['lostReason']) ?? undefined,
    lostReasonNotes: row.lost_reason_notes ?? undefined,
    lostAt: row.lost_at ?? undefined,
    convertedCustomerId: row.converted_client_id ?? undefined,
    convertedAt: row.converted_at ?? undefined,
    assignmentHistory: historyByLeadId.get(row.id) ?? [],
  };
}

export function mapClient(
  row: DbClientRow,
  historyByClientId: Map<string, AssignmentHistoryEntry[]>
): Customer {
  return {
    id: row.id,
    customerCode: row.client_code,
    sourceLeadId: row.source_lead_id ?? undefined,
    fullName: row.full_name,
    email: row.email ?? '',
    phone: row.phone,
    dateOfBirth: row.date_of_birth ?? '',
    age: row.age ?? undefined,
    experienceLevel: row.experience_level ?? undefined,
    highestQualification: row.highest_qualification ?? undefined,
    nationality: row.nationality ?? '',
    passportNumber: row.passport_number ?? '',
    currentCity: row.current_city ?? '',
    interestedDestination: row.interested_destination,
    visaCategory: row.visa_category,
    serviceCategory: normalizeServiceCategory(row.service_category),
    serviceSubcategory: row.service_subcategory ?? undefined,
    serviceDetails: row.service_details ?? undefined,
    journeyStep: row.journey_step ?? undefined,
    assignedCounsellorId: row.assigned_counsellor_id ?? '',
    status: (row.status as Customer['status']) ?? 'Active',
    joinedDate: row.joined_date,
    notes: row.notes ?? '',
    assignmentHistory: historyByClientId.get(row.id) ?? [],
  };
}

export function mapFollowUp(row: DbFollowUpRow, counsellors: Counsellor[]): FollowUp {
  const cName =
    counsellors.find((c) => c.id === row.assigned_counsellor_id)?.name ?? 'Unassigned';
  return {
    id: row.id,
    subjectType: row.subject_type,
    subjectId: (row.subject_type === 'Lead' ? row.lead_id : row.client_id) ?? '',
    leadId: row.lead_id ?? undefined,
    subjectName: row.subject_name,
    assignedCounsellorId: row.assigned_counsellor_id ?? '',
    assignedCounsellorName: cName,
    followUpDate: row.follow_up_date,
    followUpTime: row.follow_up_time ?? undefined,
    type: row.type as FollowUp['type'],
    notes: row.notes,
    outcome: row.outcome ?? undefined,
    previousStage: (row.previous_stage as FollowUp['previousStage']) ?? undefined,
    newStage: (row.new_stage as FollowUp['newStage']) ?? undefined,
    nextFollowUpDate: row.next_follow_up_date ?? undefined,
    nextFollowUpTime: row.next_follow_up_time ?? undefined,
    status: row.status as FollowUp['status'],
    completedAt: row.completed_at ?? undefined,
    createdAt: row.created_at ?? undefined,
  };
}

export function mapAppointment(
  row: DbAppointmentRow,
  clients: Customer[],
  counsellors: Counsellor[]
): Appointment {
  const clientName = clients.find((c) => c.id === row.client_id)?.fullName ?? 'Client';
  const cName = counsellors.find((c) => c.id === row.counsellor_id)?.name ?? 'Employee';
  return {
    id: row.id,
    customerId: row.client_id,
    customerName: clientName,
    counsellorId: row.counsellor_id,
    counsellorName: cName,
    date: row.appointment_date,
    time: row.appointment_time,
    type: row.type as Appointment['type'],
    locationOrLink: row.location_or_link,
    status: row.status as Appointment['status'],
    notes: row.notes ?? '',
  };
}

export function mapQuotation(row: DbQuotationRow, invoices: Invoice[]): Quotation {
  const linkedInv = row.converted_invoice_id
    ? invoices.find((i) => i.id === row.converted_invoice_id)
    : invoices.find((i) => i.sourceQuotationId === row.id);
  return {
    id: row.id,
    quotationNumber: row.quotation_number,
    subjectType: row.subject_type,
    subjectId: (row.subject_type === 'Lead' ? row.lead_id : row.client_id) ?? '',
    subjectName: row.subject_name,
    subjectEmail: row.subject_email ?? undefined,
    subjectPhone: row.subject_phone ?? undefined,
    destinationCountry: row.destination_country,
    visaCategory: row.visa_category,
    serviceCategory: normalizeServiceCategory(row.service_category) ?? 'Permanent Residency',
    serviceDescription: row.service_description,
    consultancyFee: Number(row.consultancy_fee),
    additionalCharges: Number(row.additional_charges),
    discount: Number(row.discount),
    totalAmount: Number(row.total_amount),
    createdDate: row.created_date,
    expiryDate: row.expiry_date,
    status: row.status as Quotation['status'],
    notes: row.notes ?? '',
    convertedInvoiceId: linkedInv?.id ?? row.converted_invoice_id ?? undefined,
    convertedAt: row.converted_at ?? undefined,
    createdAt: row.created_at.slice(0, 10),
    updatedAt: row.updated_at.slice(0, 10),
  };
}

export function mapInvoicePayment(row: DbInvoicePaymentRow): InvoicePaymentRecord {
  return {
    id: row.id,
    amount: Number(row.amount),
    paymentDate: row.payment_date,
    method: row.method as InvoicePaymentRecord['method'],
    reference: row.reference ?? undefined,
    notes: row.notes ?? undefined,
  };
}

export function mapInvoice(
  row: DbInvoiceRow,
  clients: Customer[],
  quotationsRaw: DbQuotationRow[],
  paymentsByInvoice: Map<string, InvoicePaymentRecord[]>
): Invoice {
  const client = clients.find((c) => c.id === row.client_id);
  const srcQt = row.source_quotation_id
    ? quotationsRaw.find((q) => q.id === row.source_quotation_id)
    : undefined;
  return {
    id: row.id,
    invoiceNumber: row.invoice_number,
    customerId: row.client_id,
    customerName: client?.fullName ?? srcQt?.subject_name ?? 'Client',
    customerEmail: client?.email ?? srcQt?.subject_email ?? undefined,
    customerPhone: client?.phone ?? srcQt?.subject_phone ?? undefined,
    sourceQuotationId: row.source_quotation_id ?? undefined,
    sourceQuotationNumber: srcQt?.quotation_number ?? undefined,
    serviceCategory: normalizeServiceCategory(row.service_category),
    serviceDescription: row.service_description,
    invoiceDate: row.invoice_date,
    dueDate: row.due_date,
    totalAmount: Number(row.total_amount),
    amountPaid: Number(row.amount_paid),
    balanceDue: Number(row.balance_due),
    status: row.status as Invoice['status'],
    notes: row.notes ?? '',
    paymentHistory: paymentsByInvoice.get(row.id) ?? [],
    createdAt: row.created_at.slice(0, 10),
    updatedAt: row.updated_at.slice(0, 10),
  };
}

export function mapActivity(row: DbActivityLogRow): ActivityItem {
  const formattedTime = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(row.created_at));

  return {
    id: row.id,
    entityType:
      row.entity_type === 'counsellor' ? 'lead' : (row.entity_type as ActivityItem['entityType']),
    entityId: row.entity_id,
    title: row.title,
    description: row.description,
    actor: row.actor_name,
    timestamp: formattedTime,
    createdAt: row.created_at,
    activityType: row.activity_type ?? undefined,
    previousValue: row.previous_value ?? undefined,
    newValue: row.new_value ?? undefined,
  };
}

export function mergeSettings(
  raw: Partial<AppSettings> | null | undefined,
  themePref: 'light' | 'dark',
  role: WorkspaceRole
): AppSettings {
  return {
    general: { ...defaultSettings.general, ...raw?.general },
    company: { ...defaultSettings.company, ...raw?.company },
    notifications: { ...defaultSettings.notifications, ...raw?.notifications },
    display: { ...defaultSettings.display, ...raw?.display },
    application: {
      ...defaultSettings.application,
      ...raw?.application,
      defaultServiceCategory:
        normalizeServiceCategory(raw?.application?.defaultServiceCategory) ??
        defaultSettings.application.defaultServiceCategory,
    },
    appearance: {
      activeRole: role,
      roleThemes: {
        Admin: role === 'Admin' ? themePref : 'light',
        Employee: role === 'Employee' ? themePref : 'light',
      },
    },
    serviceCatalog:
      Array.isArray(raw?.serviceCatalog) && raw.serviceCatalog.length > 0
        ? raw.serviceCatalog
        : defaultSettings.serviceCatalog,
    immigrationJourney:
      Array.isArray(raw?.immigrationJourney) && raw.immigrationJourney.length > 0
        ? raw.immigrationJourney
        : defaultSettings.immigrationJourney,
  };
}
