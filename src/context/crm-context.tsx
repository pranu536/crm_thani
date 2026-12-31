'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ActivityItem,
  AppSettings,
  Appointment,
  AuthSession,
  Counsellor,
  CRMDocument,
  Customer,
  DocumentActivityEntry,
  DocumentChecklistServiceKey,
  DocumentChecklistTemplateItem,
  DocumentDownloadLog,
  DocumentEntityType,
  DocumentNumberType,
  DocumentNumberingConfig,
  DocumentTypeOption,
  EmployeePermissionMap,
  FollowUp,
  FollowUpStatus,
  FollowUpType,
  GlobalModuleAvailability,
  Invoice,
  InvoicePaymentRecord,
  InvoiceStatus,
  Lead,
  LeadStage,
  LeadStatus,
  LostReason,
  Quotation,
  ThemeMode,
  WorkspaceRole,
} from '@/types';
import { defaultSettings } from '@/data/mock-analytics';
import { ALLOWED_STAGE_TRANSITIONS, THEME_STORAGE_KEY, formatLeadStageLabel } from '@/lib/constants';
import { getInitials } from '@/lib/utils';
import { clearLegacyLocalCRMData, readLegacyLocalCRMData } from '@/lib/crm-store';
import { getRolePermissions, type RolePermissions } from '@/lib/rbac';
import { buildDefaultGlobalModuleAvailability } from '@/lib/permissions';
import {
  DEFAULT_DOCUMENT_NUMBERING,
  mapDocumentNumberingRow,
  type DbDocumentNumberingRow,
} from '@/lib/document-numbering';
import {
  checkRemoteContactDuplicate,
  checkRemoteEmployeeDuplicate,
  firstDuplicateErrorMessage,
  formatContactDuplicateError,
} from '@/lib/contact-duplicate-rpc';
import { toE164PhoneNumber } from '@/lib/phone';
import {
  CLIENT_PHONE_VALIDATION_MESSAGE,
  PHONE_VALIDATION_MESSAGE,
  findCrossEntityContactDuplicates,
  findDuplicateCounsellor,
  findDuplicateFollowUpActivity,
  isValidClientPhoneNumber,
  isValidPhoneNumber,
  normalizeEmail,
  normalizePhoneNumber,
  toLocalDateISO,
  validateEmployeePhoneNumber,
} from '@/lib/followup-analytics';
import {
  DEFAULT_DOCUMENT_CHECKLIST_TEMPLATES,
  buildDemoDocumentsForCRM,
  canAccessDocumentEntity,
  cloneChecklistTemplates,
  detectFileFormat,
  formatFileSize,
  simulateDemoScan,
  validateSelectedFiles,
} from '@/lib/document-management';
import { createClient } from '@/lib/supabase/client';
import {
  mapActivity,
  mapAppointment,
  mapAssignmentHistory,
  mapClient,
  mapCounsellor,
  mapEmployeePermissionRows,
  mapFollowUp,
  mapInvoice,
  mapInvoicePayment,
  mapLead,
  mapModuleAccessRows,
  mapQuotation,
  mergeSettings,
  type DbActivityLogRow,
  type DbAppointmentRow,
  type DbAssignmentHistoryRow,
  type DbClientRow,
  type DbCounsellorRow,
  type DbCrmModuleAccessRow,
  type DbEmployeePermissionRow,
  type DbFollowUpRow,
  type DbInvoicePaymentRow,
  type DbInvoiceRow,
  type DbLeadRow,
  type DbProfileRow,
  type DbQuotationRow,
} from '@/lib/supabase/mappers';

export interface CounsellorMutationInput {
  name: string;
  email: string;
  phone: string;
  specialization: string;
  status: Counsellor['status'];
  targetConversions: number;
  enableLogin: boolean;
  loginEmail?: string;
  password?: string;
  permissions?: EmployeePermissionMap;
}

interface CRMContextValue {
  leads: Lead[];
  customers: Customer[];
  counsellors: Counsellor[];
  quotations: Quotation[];
  invoices: Invoice[];
  appointments: Appointment[];
  followUps: FollowUp[];
  activities: ActivityItem[];
  settings: AppSettings;
  isLoadingAuth: boolean;
  isLoadingData: boolean;
  dbError: string | null;
  clearDbError: () => void;
  refreshData: () => Promise<void>;
  getCounsellorName: (id: string) => string;
  addLead: (input: Omit<Lead, 'id' | 'updatedAt' | 'stage'> & { stage?: LeadStage }) => Promise<Lead>;
  updateLead: (id: string, input: Partial<Lead>) => Promise<void>;
  moveLeadStage: (id: string, stage: LeadStage) => Promise<void>;
  markLeadAsLost: (id: string, reason: LostReason, explanation?: string) => Promise<void>;
  reassignLeadWithReason: (leadId: string, newCounsellorId: string, reason: string) => Promise<void>;
  recordLeadFollowUpActivity: (input: {
    leadId: string;
    activityDate: string;
    activityTime: string;
    type: FollowUpType;
    remarks: string;
    outcome: string;
    newStage: LeadStage;
    nextFollowUpDate?: string;
    nextFollowUpTime?: string;
    lostReason?: LostReason;
    lostNotes?: string;
    status?: FollowUpStatus;
    followUpId?: string;
  }) => Promise<FollowUp>;
  readNotificationIds: string[];
  markNotificationRead: (notificationId: string) => Promise<void>;
  markAllNotificationsRead: (notificationIds: string[]) => Promise<void>;
  deleteLead: (id: string) => Promise<void>;
  findMatchingCustomerForLead: (lead: Lead) => Customer | null;
  convertLeadToCustomer: (
    leadId: string,
    options?: { linkCustomerId?: string; force?: boolean }
  ) => Promise<Customer | null>;
  addCustomer: (
    input: Omit<Customer, 'id' | 'customerCode' | 'joinedDate'> & { customerCode?: string }
  ) => Promise<Customer>;
  updateCustomer: (id: string, input: Partial<Customer>) => Promise<void>;
  deleteCustomer: (id: string) => Promise<void>;
  addCounsellor: (input: CounsellorMutationInput) => Promise<Counsellor>;
  updateCounsellor: (id: string, input: Partial<CounsellorMutationInput>) => Promise<void>;
  deleteCounsellor: (id: string) => Promise<void>;
  assignLeadToCounsellor: (leadId: string, counsellorId: string, note?: string) => Promise<void>;
  assignCustomerToCounsellor: (
    customerId: string,
    counsellorId: string,
    note?: string
  ) => Promise<void>;
  deactivateCounsellorAccess: (counsellorId: string) => Promise<void>;
  reactivateCounsellorAccess: (counsellorId: string) => Promise<void>;
  reassignCounsellorCaseload: (
    fromCounsellorId: string,
    toCounsellorId: string,
    options: { includeLeads: boolean; includeCustomers: boolean; note?: string }
  ) => Promise<{ movedLeads: number; movedCustomers: number }>;
  addQuotation: (
    input: Omit<
      Quotation,
      'id' | 'quotationNumber' | 'totalAmount' | 'createdAt' | 'updatedAt'
    > & { quotationNumber?: string }
  ) => Promise<Quotation>;
  updateQuotation: (id: string, input: Partial<Quotation>) => Promise<void>;
  deleteQuotation: (id: string) => Promise<void>;
  convertQuotationToInvoice: (quotationId: string) => Promise<Invoice | null>;
  addInvoice: (
    input: Omit<
      Invoice,
      'id' | 'invoiceNumber' | 'amountPaid' | 'balanceDue' | 'paymentHistory' | 'createdAt' | 'updatedAt'
    > & {
      invoiceNumber?: string;
      amountPaid?: number;
      paymentHistory?: InvoicePaymentRecord[];
    }
  ) => Promise<Invoice>;
  updateInvoice: (id: string, input: Partial<Invoice>) => Promise<void>;
  deleteInvoice: (id: string) => Promise<void>;
  recordInvoicePayment: (
    invoiceId: string,
    payment: Omit<InvoicePaymentRecord, 'id'>
  ) => Promise<Invoice | null>;
  addAppointment: (input: Omit<Appointment, 'id'>) => Promise<Appointment>;
  updateAppointment: (id: string, input: Partial<Appointment>) => Promise<void>;
  cancelAppointment: (id: string) => Promise<void>;
  deleteAppointment: (id: string) => Promise<void>;
  addFollowUp: (input: Omit<FollowUp, 'id'>) => Promise<FollowUp>;
  updateFollowUp: (id: string, input: Partial<FollowUp>) => Promise<void>;
  completeFollowUp: (id: string) => Promise<void>;
  deleteFollowUp: (id: string) => Promise<void>;
  updateSettings: (next: AppSettings) => Promise<void>;
  resetSettings: () => Promise<void>;
  theme: ThemeMode;
  activeRole: WorkspaceRole;
  session: AuthSession;
  permissions: RolePermissions;
  globalModuleAvailability: GlobalModuleAvailability;
  employeePermissionsByCounsellor: Record<string, EmployeePermissionMap>;
  updatePermissionsConfig: (payload: {
    globalModules?: GlobalModuleAvailability;
    counsellorId?: string;
    permissions?: EmployeePermissionMap;
  }) => Promise<void>;
  documentNumbering: Record<DocumentNumberType, DocumentNumberingConfig>;
  updateDocumentNumbering: (
    config: Omit<DocumentNumberingConfig, 'nextSequence' | 'lastSequenceYear'>
  ) => Promise<DocumentNumberingConfig>;
  currentCounsellor: Counsellor | null;
  authNotice: string | null;
  clearAuthNotice: () => void;
  signInWithPassword: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  logout: (reason?: string) => Promise<void>;
  setTheme: (mode: ThemeMode) => Promise<void>;
  hasLegacyLocalData: boolean;
  importLegacyLocalData: () => Promise<{ ok: boolean; error?: string; summary?: string }>;
  dismissLegacyLocalData: () => void;
  documents: CRMDocument[];
  documentActivityLogs: DocumentActivityEntry[];
  documentDownloadLogs: DocumentDownloadLog[];
  checklistTemplates: Record<DocumentChecklistServiceKey, DocumentChecklistTemplateItem[]>;
  uploadDocuments: (input: {
    entityType: DocumentEntityType;
    entityId: string;
    files: File[];
    documentType: DocumentTypeOption;
    customDocumentName?: string;
    checklistItemId?: string;
    isRequired?: boolean;
    issueDate?: string;
    expiryDate?: string;
    replacesDocumentId?: string;
  }) => Promise<{ uploaded: CRMDocument[]; errors: string[] }>;
  requestDocument: (input: {
    entityType: DocumentEntityType;
    entityId: string;
    documentType: DocumentTypeOption;
    documentName: string;
    checklistItemId?: string;
    isRequired?: boolean;
  }) => Promise<CRMDocument>;
  verifyDocument: (documentId: string) => Promise<void>;
  rejectDocument: (documentId: string, reason: string) => Promise<void>;
  updateDocumentExpiry: (
    documentId: string,
    issueDate?: string,
    expiryDate?: string
  ) => Promise<void>;
  recordDocumentDownload: (documentId: string) => Promise<void>;
  updateChecklistTemplate: (
    serviceKey: DocumentChecklistServiceKey,
    items: DocumentChecklistTemplateItem[]
  ) => void;
  resetChecklistTemplates: () => void;
}

const UNAUTH_SESSION: AuthSession = {
  authenticated: false,
  role: 'Employee',
  userId: '',
  name: '',
  email: '',
};

const CRMContext = createContext<CRMContextValue | undefined>(undefined);

function todayISO(): string {
  return toLocalDateISO(new Date());
}

function addDaysISO(baseDate: string, days: number): string {
  const [y, m, d] = baseDate.split('-').map(Number);
  if (!y || !m || !d) return baseDate;
  const dt = new Date(y, m - 1, d + days);
  return toLocalDateISO(dt);
}

function computeInvoiceStatus(
  totalAmount: number,
  amountPaid: number,
  dueDate: string,
  requestedStatus?: InvoiceStatus
): InvoiceStatus {
  if (amountPaid >= totalAmount && totalAmount > 0) return 'Paid';
  if (amountPaid > 0 && amountPaid < totalAmount) return 'Partially Paid';
  if (requestedStatus === 'Overdue') return 'Overdue';
  if (dueDate && dueDate < todayISO()) return 'Overdue';
  return requestedStatus ?? 'Pending';
}

function defaultStatusForStage(stage: LeadStage): LeadStatus {
  switch (stage) {
    case 'Converted':
      return 'Converted';
    case 'Lost':
      return 'Lost';
    case 'Payment Pending':
      return 'Payment Pending';
    case 'Documents Pending':
      return 'Documents Pending';
    case 'Interested':
      return 'Interested';
    case 'Contacted':
      return 'Contacted';
    case 'New':
    default:
      return 'New';
  }
}

export function CRMProvider({ children }: { children: React.ReactNode }) {
  const supabase = useMemo(() => createClient(), []);

  const [session, setSession] = useState<AuthSession>(UNAUTH_SESSION);
  const [currentCounsellor, setCurrentCounsellor] = useState<Counsellor | null>(null);
  const [theme, setThemeState] = useState<ThemeMode>('light');
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [dbError, setDbError] = useState<string | null>(null);

  const [leads, setLeads] = useState<Lead[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [counsellors, setCounsellors] = useState<Counsellor[]>([]);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [followUps, setFollowUps] = useState<FollowUp[]>([]);
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [settings, setSettings] = useState<AppSettings>(defaultSettings);
  const [globalModuleAvailability, setGlobalModuleAvailability] = useState<GlobalModuleAvailability>(
    () => buildDefaultGlobalModuleAvailability()
  );
  const [employeePermissionsByCounsellor, setEmployeePermissionsByCounsellor] = useState<
    Record<string, EmployeePermissionMap>
  >({});
  const [documentNumbering, setDocumentNumbering] = useState<
    Record<DocumentNumberType, DocumentNumberingConfig>
  >(() => DEFAULT_DOCUMENT_NUMBERING);
  const [readNotificationIds, setReadNotificationIds] = useState<string[]>([]);
  const [hasLegacyLocalData, setHasLegacyLocalData] = useState(false);

  // Frontend-only local demo state for Document Management System (zero Supabase/database persistence)
  const [documents, setDocuments] = useState<CRMDocument[]>([]);
  const [documentActivityLogs, setDocumentActivityLogs] = useState<DocumentActivityEntry[]>([]);
  const [documentDownloadLogs, setDocumentDownloadLogs] = useState<DocumentDownloadLog[]>([]);
  const [checklistTemplates, setChecklistTemplates] = useState<
    Record<DocumentChecklistServiceKey, DocumentChecklistTemplateItem[]>
  >(() => cloneChecklistTemplates(DEFAULT_DOCUMENT_CHECKLIST_TEMPLATES));
  const docsSeededRef = useRef(false);
  const createdObjectUrlsRef = useRef<Set<string>>(new Set());
  const inFlightFollowUpKeysRef = useRef<Set<string>>(new Set());
  const inFlightConversionIdsRef = useRef<Set<string>>(new Set());

  const permissions = useMemo(() => {
    const activeEmployeePerms = session.counsellorId
      ? employeePermissionsByCounsellor[session.counsellorId]
      : undefined;
    return getRolePermissions(session, activeEmployeePerms, globalModuleAvailability);
  }, [session, employeePermissionsByCounsellor, globalModuleAvailability]);
  const inFlightLoadRef = useRef<{ userId: string; promise: Promise<void> } | null>(null);
  const lastSyncRef = useRef<number>(0);

  const applyThemeDOM = useCallback((mode: ThemeMode) => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', mode === 'dark');
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, mode);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const resetEmptyState = useCallback(() => {
    setSession(UNAUTH_SESSION);
    setCurrentCounsellor(null);
    setLeads([]);
    setCustomers([]);
    setCounsellors([]);
    setQuotations([]);
    setInvoices([]);
    setAppointments([]);
    setFollowUps([]);
    setActivities([]);
    setSettings(defaultSettings);
    setGlobalModuleAvailability(buildDefaultGlobalModuleAvailability());
    setEmployeePermissionsByCounsellor({});
    setDocumentNumbering(DEFAULT_DOCUMENT_NUMBERING);
    setReadNotificationIds([]);
    setHasLegacyLocalData(false);
    for (const url of createdObjectUrlsRef.current) {
      URL.revokeObjectURL(url);
    }
    createdObjectUrlsRef.current.clear();
    docsSeededRef.current = false;
    setDocuments([]);
    setDocumentActivityLogs([]);
    setDocumentDownloadLogs([]);
  }, []);

  const loadWorkspaceData = useCallback(
    async (userId: string) => {
      if (inFlightLoadRef.current?.userId === userId) {
        return inFlightLoadRef.current.promise;
      }

      const task = (async () => {
        setIsLoadingData(true);
        setDbError(null);
      try {
        const { data: profileRow, error: profileError } = await supabase
          .from('profiles')
          .select('id, full_name, email, role, is_active, theme_preference, read_notification_ids')
          .eq('id', userId)
          .single<DbProfileRow>();

        if (profileError || !profileRow) {
          throw new Error(profileError?.message ?? 'User profile not found.');
        }

        if (!profileRow.is_active) {
          await supabase.auth.signOut();
          resetEmptyState();
          setAuthNotice('Your account has been deactivated by an administrator.');
          return;
        }

        const [cnsRes, moduleAccessRes, empPermsRes] = await Promise.all([
          supabase.from('counsellors').select('*').order('created_at', { ascending: false }),
          supabase.from('crm_modules_access').select('module_key, employee_enabled'),
          supabase
            .from('employee_permissions')
            .select('counsellor_id, module_key, can_view, can_create, can_edit, can_delete'),
        ]);
        if (cnsRes.error) throw new Error(cnsRes.error.message);
        if (moduleAccessRes.error) throw new Error(moduleAccessRes.error.message);
        if (empPermsRes.error) throw new Error(empPermsRes.error.message);

        const cnsRows = cnsRes.data;
        const mappedModuleAccess = mapModuleAccessRows(
          (moduleAccessRes.data ?? []) as DbCrmModuleAccessRow[]
        );
        const mappedEmpPerms = mapEmployeePermissionRows(
          (empPermsRes.data ?? []) as DbEmployeePermissionRow[]
        );
        const mappedCounsellors = ((cnsRows ?? []) as DbCounsellorRow[]).map((c) =>
          mapCounsellor(c, mappedEmpPerms[c.id])
        );
        let selfCounsellor: Counsellor | null = null;

        const resolvedRole: WorkspaceRole =
          profileRow.role === 'Admin' ? 'Admin' : 'Employee';

        if (resolvedRole === 'Employee') {
          const selfRow = ((cnsRows ?? []) as DbCounsellorRow[]).find(
            (c) => c.user_id === userId
          );
          if (!selfRow || selfRow.status === 'Inactive' || !selfRow.account_enabled) {
            await supabase.auth.signOut();
            resetEmptyState();
            setAuthNotice('This employee account has been deactivated by an administrator.');
            return;
          }
          selfCounsellor = mappedCounsellors.find((c) => c.id === selfRow.id) ?? null;
        }

        const [
          leadsRes,
          clientsRes,
          followUpsRes,
          apptsRes,
          quotesRes,
          invoicesRes,
          paymentsRes,
          historyRes,
          activityRes,
          settingsRes,
        ] = await Promise.all([
          supabase.from('leads').select('*').order('created_at', { ascending: false }),
          supabase.from('clients').select('*').order('created_at', { ascending: false }),
          supabase.from('follow_ups').select('*').order('follow_up_date', { ascending: true }),
          supabase.from('appointments').select('*').order('appointment_date', { ascending: true }),
          supabase.from('quotations').select('*').order('created_at', { ascending: false }),
          supabase.from('invoices').select('*').order('created_at', { ascending: false }),
          supabase.from('invoice_payments').select('*').order('payment_date', { ascending: false }),
          supabase
            .from('assignment_history')
            .select('*')
            .order('created_at', { ascending: false }),
          supabase
            .from('activity_logs')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(100),
          supabase.from('workspace_settings').select('settings').eq('id', 1).maybeSingle(),
        ]);

        const docNumberingRes =
          resolvedRole === 'Admin'
            ? await supabase.from('document_numbering_configs').select('*')
            : { data: null, error: null };
        if (docNumberingRes.error) throw new Error(docNumberingRes.error.message);

        const firstErr =
          leadsRes.error ??
          clientsRes.error ??
          followUpsRes.error ??
          apptsRes.error ??
          quotesRes.error ??
          invoicesRes.error ??
          paymentsRes.error ??
          historyRes.error ??
          activityRes.error ??
          settingsRes.error;
        if (firstErr) throw new Error(firstErr.message);

        const leadHistMap = new Map<string, ReturnType<typeof mapAssignmentHistory>[]>();
        const clientHistMap = new Map<string, ReturnType<typeof mapAssignmentHistory>[]>();
        for (const h of (historyRes.data ?? []) as DbAssignmentHistoryRow[]) {
          const entry = mapAssignmentHistory(h);
          if (h.entity_type === 'lead' && h.lead_id) {
            leadHistMap.set(h.lead_id, [...(leadHistMap.get(h.lead_id) ?? []), entry]);
          } else if (h.entity_type === 'client' && h.client_id) {
            clientHistMap.set(h.client_id, [...(clientHistMap.get(h.client_id) ?? []), entry]);
          }
        }

        const paymentsByInv = new Map<string, InvoicePaymentRecord[]>();
        for (const p of (paymentsRes.data ?? []) as DbInvoicePaymentRow[]) {
          paymentsByInv.set(p.invoice_id, [
            ...(paymentsByInv.get(p.invoice_id) ?? []),
            mapInvoicePayment(p),
          ]);
        }

        const mappedClients = ((clientsRes.data ?? []) as DbClientRow[]).map((c) =>
          mapClient(c, clientHistMap)
        );
        const mappedLeads = ((leadsRes.data ?? []) as DbLeadRow[]).map((l) =>
          mapLead(l, leadHistMap)
        );
        const quotesRaw = (quotesRes.data ?? []) as DbQuotationRow[];
        const mappedInvoices = ((invoicesRes.data ?? []) as DbInvoiceRow[]).map((inv) =>
          mapInvoice(inv, mappedClients, quotesRaw, paymentsByInv)
        );
        const mappedQuotations = quotesRaw.map((q) => mapQuotation(q, mappedInvoices));
        const mappedAppointments = ((apptsRes.data ?? []) as DbAppointmentRow[]).map((a) =>
          mapAppointment(a, mappedClients, mappedCounsellors)
        );
        const mappedFollowUps = ((followUpsRes.data ?? []) as DbFollowUpRow[]).map((f) =>
          mapFollowUp(f, mappedCounsellors)
        );
        const mappedActivities = ((activityRes.data ?? []) as DbActivityLogRow[]).map(mapActivity);

        const nextTheme: ThemeMode = profileRow.theme_preference === 'dark' ? 'dark' : 'light';
        const mergedSettings = mergeSettings(
          (settingsRes.data?.settings as Partial<AppSettings> | undefined) ?? undefined,
          nextTheme,
          resolvedRole
        );

        setCounsellors(mappedCounsellors);
        setGlobalModuleAvailability(mappedModuleAccess);
        setEmployeePermissionsByCounsellor(mappedEmpPerms);
        if (resolvedRole === 'Admin' && docNumberingRes.data) {
          const rows = docNumberingRes.data as DbDocumentNumberingRow[];
          const qRow = rows.find((r) => r.doc_type === 'quotation');
          const iRow = rows.find((r) => r.doc_type === 'invoice');
          setDocumentNumbering({
            quotation: qRow ? mapDocumentNumberingRow(qRow) : DEFAULT_DOCUMENT_NUMBERING.quotation,
            invoice: iRow ? mapDocumentNumberingRow(iRow) : DEFAULT_DOCUMENT_NUMBERING.invoice,
          });
        } else {
          setDocumentNumbering(DEFAULT_DOCUMENT_NUMBERING);
        }
        setCurrentCounsellor(selfCounsellor);
        setLeads(mappedLeads);
        setCustomers(mappedClients);
        setQuotations(mappedQuotations);
        setInvoices(mappedInvoices);
        setAppointments(mappedAppointments);
        setFollowUps(mappedFollowUps);
        setActivities(mappedActivities);
        setSettings(mergedSettings);
        setThemeState(nextTheme);
        applyThemeDOM(nextTheme);
        setReadNotificationIds(
          Array.isArray(profileRow.read_notification_ids)
            ? profileRow.read_notification_ids.filter((id): id is string => typeof id === 'string')
            : []
        );

        if (!docsSeededRef.current && (mappedClients.length > 0 || mappedLeads.length > 0)) {
          const seeded = buildDemoDocumentsForCRM(
            mappedClients,
            mappedLeads,
            mappedCounsellors,
            new Date()
          );
          setDocuments(seeded.documents);
          setDocumentActivityLogs(seeded.activityLogs);
          setDocumentDownloadLogs(seeded.downloadLogs);
          docsSeededRef.current = true;
        }

        setSession({
          authenticated: true,
          role: resolvedRole,
          userId: profileRow.id,
          counsellorId: selfCounsellor?.id,
          name: profileRow.full_name || selfCounsellor?.name || profileRow.email,
          email: profileRow.email,
        });

        setHasLegacyLocalData(
          resolvedRole === 'Admin' && Boolean(readLegacyLocalCRMData())
        );
      } catch (err) {
        setDbError(err instanceof Error ? err.message : 'Unable to load workspace data.');
      } finally {
        setIsLoadingData(false);
        inFlightLoadRef.current = null;
        lastSyncRef.current = Date.now();
      }
      })();

      inFlightLoadRef.current = { userId, promise: task };
      return task;
    },
    [supabase, applyThemeDOM, resetEmptyState]
  );

  useEffect(() => {
    let active = true;

    async function initAuth() {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!active) return;
        if (user) {
          await loadWorkspaceData(user.id);
        } else {
          resetEmptyState();
        }
      } finally {
        if (active) setIsLoadingAuth(false);
      }
    }

    initAuth();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, authSession) => {
      if (!active) return;
      if (event === 'SIGNED_OUT' || !authSession?.user) {
        resetEmptyState();
        setIsLoadingAuth(false);
        return;
      }
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        await loadWorkspaceData(authSession.user.id);
        setIsLoadingAuth(false);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [supabase, loadWorkspaceData, resetEmptyState]);

  const refreshData = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      await loadWorkspaceData(user.id);
    }
  }, [supabase, loadWorkspaceData]);

  useEffect(() => {
    if (!session.authenticated || typeof window === 'undefined') return;
    const handleFocusOrVisible = () => {
      if (document.visibilityState === 'hidden') return;
      if (Date.now() - lastSyncRef.current < 3000) return;
      void refreshData();
    };
    window.addEventListener('focus', handleFocusOrVisible);
    document.addEventListener('visibilitychange', handleFocusOrVisible);
    return () => {
      window.removeEventListener('focus', handleFocusOrVisible);
      document.removeEventListener('visibilitychange', handleFocusOrVisible);
    };
  }, [session.authenticated, refreshData]);

  const logActivity = useCallback(
    async (params: {
      entityType: ActivityItem['entityType'] | 'counsellor';
      entityId: string;
      leadId?: string;
      clientId?: string;
      title: string;
      description: string;
      activityType?: string;
      previousValue?: string;
      newValue?: string;
    }) => {
      if (!session.authenticated) return;
      await supabase.from('activity_logs').insert({
        entity_type: params.entityType,
        entity_id: params.entityId,
        lead_id: params.leadId ?? null,
        client_id: params.clientId ?? null,
        title: params.title,
        description: params.description,
        actor_id: session.userId,
        actor_name: session.name || session.email || 'User',
        activity_type: params.activityType ?? null,
        previous_value: params.previousValue ?? null,
        new_value: params.newValue ?? null,
      });
    },
    [supabase, session]
  );

  const getCounsellorName = useCallback(
    (id: string) => {
      if (!id) return 'Unassigned';
      return counsellors.find((c) => c.id === id)?.name ?? 'Unassigned';
    },
    [counsellors]
  );

  const addLead = async (
    input: Omit<Lead, 'id' | 'updatedAt' | 'stage'> & { stage?: LeadStage }
  ): Promise<Lead> => {
    setDbError(null);
    const standardizedPhone = toE164PhoneNumber(input.phone);
    if (!isValidPhoneNumber(standardizedPhone)) {
      throw new Error(PHONE_VALIDATION_MESSAGE);
    }
    const localDuplicate = findCrossEntityContactDuplicates(
      { email: input.email, phone: standardizedPhone },
      leads,
      customers
    );
    const localDuplicateMessage = firstDuplicateErrorMessage(localDuplicate);
    if (localDuplicateMessage) {
      throw new Error(localDuplicateMessage);
    }

    const remoteDuplicate = await checkRemoteContactDuplicate(supabase, {
      email: input.email,
      phone: standardizedPhone,
    });
    const remoteDuplicateMessage = firstDuplicateErrorMessage(remoteDuplicate);
    if (remoteDuplicateMessage) {
      throw new Error(remoteDuplicateMessage);
    }
    const stage: LeadStage = input.stage ?? 'New';
    const initialStatus: LeadStatus = input.status ?? defaultStatusForStage(stage);
    if (
      stage === 'Converted' ||
      stage === 'Lost' ||
      initialStatus === 'Converted' ||
      initialStatus === 'Lost'
    ) {
      throw new Error(
        'Leads cannot be created directly as Converted or Lost. Create the lead first and use Convert to Client or Mark as Lost.'
      );
    }
    const assignedCounsellorId = permissions.canAssignLeads
      ? input.assignedCounsellorId || null
      : session.counsellorId || null;

    const { data, error } = await supabase
      .from('leads')
      .insert({
        full_name: input.fullName,
        email: input.email?.trim() || null,
        phone: standardizedPhone,
        current_city: input.currentCity?.trim() || null,
        age: input.age ?? null,
        experience_level: input.experienceLevel || null,
        highest_qualification: input.highestQualification || null,
        interested_destination: input.interestedDestination,
        interested_visa_type: input.interestedVisaType,
        service_category: input.serviceCategory || null,
        service_subcategory: input.serviceSubcategory || null,
        service_details: input.serviceDetails ?? {},
        source: input.source || null,
        referral_name: input.source === 'Referral' ? input.referralName?.trim() || null : null,
        partner_agency_name:
          input.source === 'Partner Agency' ? input.partnerAgencyName?.trim() || null : null,
        assigned_counsellor_id: assignedCounsellorId,
        stage,
        status: initialStatus,
        notes: input.notes?.trim() || null,
        negotiation_notes: input.negotiationNotes ?? null,
        created_date: input.createdDate || todayISO(),
        last_contact_date: input.lastContactDate || null,
        next_follow_up_at: input.nextFollowUpAt || null,
        next_follow_up_time: input.nextFollowUpTime || null,
        last_follow_up_at: new Date().toISOString(),
        last_remark: input.lastRemark?.trim() || input.notes?.trim() || null,
        created_by: session.userId || null,
      })
      .select()
      .single<DbLeadRow>();

    if (error || !data) {
      const msg = error?.message ?? 'Failed to add lead.';
      setDbError(msg);
      throw new Error(msg);
    }

    if (input.nextFollowUpAt) {
      await supabase.from('follow_ups').insert({
        subject_type: 'Lead',
        lead_id: data.id,
        client_id: null,
        subject_name: data.full_name,
        assigned_counsellor_id: assignedCounsellorId,
        follow_up_date: input.nextFollowUpAt,
        follow_up_time: input.nextFollowUpTime || '10:00',
        type: 'Call',
        notes: input.notes?.trim() || 'Initial scheduled lead follow-up.',
        status: 'Pending',
        created_by: session.userId || null,
      });
    }

    await logActivity({
      entityType: 'lead',
      entityId: data.id,
      leadId: data.id,
      title: 'Lead Created',
      description: `${data.full_name} (${data.interested_destination} · ${data.interested_visa_type}) added to ${data.stage}${data.next_follow_up_at ? ` · Next follow-up: ${data.next_follow_up_at}${data.next_follow_up_time ? ` ${data.next_follow_up_time}` : ''}` : ''}.`,
      activityType: 'Lead Created',
      newValue: data.stage,
    });

    await refreshData();
    return mapLead(data, new Map());
  };

  const updateLead = async (id: string, input: Partial<Lead>): Promise<void> => {
    setDbError(null);
    const target = leads.find((l) => l.id === id);
    if (!target) return;
    if (!permissions.canEdit('leads')) {
      throw new Error('Permission denied: you do not have permission to edit leads.');
    }
    if (input.phone !== undefined && !isValidPhoneNumber(input.phone)) {
      throw new Error(PHONE_VALIDATION_MESSAGE);
    }

    const checkPhone =
      input.phone !== undefined &&
      normalizePhoneNumber(input.phone) !== normalizePhoneNumber(target.phone);
    const checkEmail =
      input.email !== undefined &&
      Boolean(normalizeEmail(input.email)) &&
      normalizeEmail(input.email) !== normalizeEmail(target.email);

    if (checkPhone || checkEmail) {
      const localDuplicate = findCrossEntityContactDuplicates(
        {
          email: checkEmail ? input.email : undefined,
          phone: checkPhone ? input.phone : undefined,
        },
        leads,
        customers,
        {
          excludeLeadId: id,
          excludeCustomerId: target.convertedCustomerId || undefined,
        }
      );
      const localDuplicateMessage = firstDuplicateErrorMessage(localDuplicate);
      if (localDuplicateMessage) {
        throw new Error(localDuplicateMessage);
      }

      const remoteDuplicate = await checkRemoteContactDuplicate(supabase, {
        email: checkEmail ? input.email : undefined,
        phone: checkPhone ? input.phone : undefined,
        excludeLeadId: id,
        excludeCustomerId: target.convertedCustomerId || undefined,
      });
      const remoteDuplicateMessage = firstDuplicateErrorMessage(remoteDuplicate);
      if (remoteDuplicateMessage) {
        throw new Error(remoteDuplicateMessage);
      }
    }

    const requestedStage =
      input.stage && input.stage !== target.stage ? input.stage : undefined;
    if (requestedStage) {
      if (requestedStage === 'Converted' || requestedStage === 'Lost') {
        throw new Error('Use Confirm Lead or Reject Lead actions for Converted and Lost stages.');
      }
      if (!ALLOWED_STAGE_TRANSITIONS[target.stage].includes(requestedStage)) {
        throw new Error(
          `Invalid stage transition from ${formatLeadStageLabel(target.stage)} to ${formatLeadStageLabel(requestedStage)}.`
        );
      }
    }
    const requestedStatus =
      input.status && input.status !== target.status ? input.status : undefined;
    if (requestedStatus === 'Converted' || requestedStatus === 'Lost') {
      throw new Error(
        'Lead Status cannot be changed directly to Converted or Lost. Use Convert to Client or Mark as Lost so Client records remain synchronized.'
      );
    }

    const nextStage = input.stage ?? target.stage;
    const nextStatus =
      input.status ??
      (input.stage && input.stage !== target.stage
        ? defaultStatusForStage(input.stage)
        : target.status);

    const payload: Record<string, unknown> = {
      ...(input.fullName !== undefined ? { full_name: input.fullName } : {}),
      ...(input.email !== undefined ? { email: input.email?.trim() || null } : {}),
      ...(input.phone !== undefined ? { phone: toE164PhoneNumber(input.phone) } : {}),
      ...(input.currentCity !== undefined
        ? { current_city: input.currentCity?.trim() || null }
        : {}),
      ...(input.age !== undefined ? { age: input.age ?? null } : {}),
      ...(input.experienceLevel !== undefined
        ? { experience_level: input.experienceLevel || null }
        : {}),
      ...(input.highestQualification !== undefined
        ? { highest_qualification: input.highestQualification || null }
        : {}),
      ...(input.interestedDestination !== undefined
        ? { interested_destination: input.interestedDestination }
        : {}),
      ...(input.interestedVisaType !== undefined
        ? { interested_visa_type: input.interestedVisaType }
        : {}),
      ...(input.serviceCategory !== undefined
        ? { service_category: input.serviceCategory || null }
        : {}),
      ...(input.serviceSubcategory !== undefined
        ? { service_subcategory: input.serviceSubcategory || null }
        : {}),
      ...(input.serviceDetails !== undefined
        ? { service_details: input.serviceDetails ?? {} }
        : {}),
      ...('source' in input ? { source: input.source || null } : {}),
      ...('referralName' in input
        ? { referral_name: input.referralName?.trim() || null }
        : {}),
      ...('partnerAgencyName' in input
        ? { partner_agency_name: input.partnerAgencyName?.trim() || null }
        : {}),
      ...(input.notes !== undefined ? { notes: input.notes?.trim() || null } : {}),
      ...(input.negotiationNotes !== undefined
        ? { negotiation_notes: input.negotiationNotes || null }
        : {}),
      ...(input.createdDate !== undefined
        ? { created_date: input.createdDate || null }
        : {}),
      ...(input.lastContactDate !== undefined
        ? { last_contact_date: input.lastContactDate || null }
        : {}),
      ...(input.nextFollowUpAt !== undefined
        ? { next_follow_up_at: input.nextFollowUpAt || null }
        : {}),
      ...(input.nextFollowUpTime !== undefined
        ? { next_follow_up_time: input.nextFollowUpTime || null }
        : {}),
      ...(input.lastRemark !== undefined
        ? { last_remark: input.lastRemark?.trim() || null }
        : {}),
      last_follow_up_at: new Date().toISOString(),
      stage: nextStage,
      status: nextStatus,
    };

    if (permissions.canAssignLeads && input.assignedCounsellorId !== undefined) {
      payload.assigned_counsellor_id = input.assignedCounsellorId || null;
    }

    const { error } = await supabase.from('leads').update(payload).eq('id', id);
    if (error) {
      setDbError(error.message);
      throw new Error(error.message);
    }

    // Keep open scheduled follow-up slot synced if Next Follow-up Date/Time changed via Edit Lead
    if (
      (input.nextFollowUpAt !== undefined || input.nextFollowUpTime !== undefined) &&
      input.nextFollowUpAt
    ) {
      const openLeadFollowUp = followUps.find(
        (f) =>
          (f.leadId === id || (f.subjectType === 'Lead' && f.subjectId === id)) &&
          f.status !== 'Completed'
      );
      if (openLeadFollowUp) {
        await supabase
          .from('follow_ups')
          .update({
            follow_up_date: input.nextFollowUpAt,
            follow_up_time: input.nextFollowUpTime || target.nextFollowUpTime || '10:00',
            assigned_counsellor_id:
              (permissions.canAssignLeads && input.assignedCounsellorId !== undefined
                ? input.assignedCounsellorId
                : target.assignedCounsellorId) || null,
          })
          .eq('id', openLeadFollowUp.id);
      } else {
        await supabase.from('follow_ups').insert({
          subject_type: 'Lead',
          lead_id: id,
          client_id: null,
          subject_name: input.fullName ?? target.fullName,
          assigned_counsellor_id:
            (permissions.canAssignLeads && input.assignedCounsellorId !== undefined
              ? input.assignedCounsellorId
              : target.assignedCounsellorId) || null,
          follow_up_date: input.nextFollowUpAt,
          follow_up_time: input.nextFollowUpTime || '10:00',
          type: 'Call',
          notes: 'Scheduled follow-up updated via lead edit.',
          status: 'Pending',
          created_by: session.userId || null,
        });
      }
    }

    const isReassigned =
      permissions.canAssignLeads &&
      input.assignedCounsellorId !== undefined &&
      input.assignedCounsellorId !== target.assignedCounsellorId;

    const prevFollowUpStr = target.nextFollowUpAt
      ? `${target.nextFollowUpAt}${target.nextFollowUpTime ? ` ${target.nextFollowUpTime}` : ''}`
      : 'None';
    const nextDateVal =
      input.nextFollowUpAt !== undefined ? input.nextFollowUpAt : target.nextFollowUpAt;
    const nextTimeVal =
      input.nextFollowUpTime !== undefined ? input.nextFollowUpTime : target.nextFollowUpTime;
    const nextFollowUpStr = nextDateVal
      ? `${nextDateVal}${nextTimeVal ? ` ${nextTimeVal}` : ''}`
      : 'None';
    const followUpScheduleChanged =
      (input.nextFollowUpAt !== undefined || input.nextFollowUpTime !== undefined) &&
      prevFollowUpStr !== nextFollowUpStr;

    await logActivity({
      entityType: 'lead',
      entityId: id,
      leadId: id,
      title: isReassigned
        ? 'Employee Reassigned'
        : requestedStage
          ? `Lead Stage Updated`
          : 'Lead Updated',
      description: isReassigned
        ? `${input.fullName ?? target.fullName} reassigned from ${getCounsellorName(target.assignedCounsellorId)} to ${getCounsellorName(input.assignedCounsellorId ?? '')}.`
        : requestedStage
          ? `${input.fullName ?? target.fullName} moved from ${target.stage} to ${requestedStage}.`
          : `Updated record for ${input.fullName ?? target.fullName}.`,
      activityType: isReassigned
        ? 'Reassigned'
        : requestedStage
          ? 'Stage Changed'
          : 'Lead Updated',
      previousValue: isReassigned
        ? getCounsellorName(target.assignedCounsellorId)
        : requestedStage
          ? target.stage
          : undefined,
      newValue: isReassigned
        ? getCounsellorName(input.assignedCounsellorId ?? '')
        : requestedStage
          ? requestedStage
          : undefined,
    });

    if (followUpScheduleChanged) {
      await logActivity({
        entityType: 'lead',
        entityId: id,
        leadId: id,
        title: 'Follow-up Rescheduled',
        description: `Updated next follow-up for ${input.fullName ?? target.fullName} from ${prevFollowUpStr} to ${nextFollowUpStr}.`,
        activityType: 'Follow-up Scheduled',
        previousValue: prevFollowUpStr,
        newValue: nextFollowUpStr,
      });
    }

    await refreshData();
  };

  const moveLeadStage = async (id: string, stage: LeadStage): Promise<void> => {
    setDbError(null);
    if (!permissions.canEdit('leads')) {
      throw new Error('Permission denied: you do not have permission to edit lead stages.');
    }
    const target = leads.find((l) => l.id === id);
    if (!target || target.stage === stage) return;
    if (!ALLOWED_STAGE_TRANSITIONS[target.stage].includes(stage)) return;
    if (stage === 'Converted' || stage === 'Lost') return;

    const nextStatus = defaultStatusForStage(stage);
    const nowIso = new Date().toISOString();
    setLeads((prev) =>
      prev.map((l) =>
        l.id === id ? { ...l, stage, status: nextStatus, lastFollowUpAt: nowIso } : l
      )
    );

    const { error } = await supabase
      .from('leads')
      .update({
        stage,
        status: nextStatus,
        last_follow_up_at: nowIso,
      })
      .eq('id', id);

    if (error) {
      setLeads((prev) => prev.map((l) => (l.id === id ? target : l)));
      setDbError(error.message);
      throw new Error(error.message);
    }

    const fromLabel = formatLeadStageLabel(target.stage);
    const toLabel = formatLeadStageLabel(stage);
    await logActivity({
      entityType: 'lead',
      entityId: id,
      leadId: id,
      title: `Moved to ${toLabel}`,
      description: `${target.fullName} moved from ${fromLabel} to ${toLabel}.`,
      activityType: 'Stage Changed',
      previousValue: fromLabel,
      newValue: toLabel,
    });

    await refreshData();
  };

  const markLeadAsLost = async (
    id: string,
    reason: LostReason,
    explanation?: string
  ): Promise<void> => {
    setDbError(null);
    const { error } = await supabase.rpc('mark_lead_as_lost', {
      p_lead_id: id,
      p_reason: reason,
      p_notes: explanation?.trim() || null,
    });
    if (error) {
      setDbError(error.message);
      throw new Error(error.message);
    }
    await refreshData();
  };

  const reassignLeadWithReason = async (
    leadId: string,
    newCounsellorId: string,
    reason: string
  ): Promise<void> => {
    if (!permissions.canAssignLeads) {
      throw new Error('Permission denied: you do not have access to reassign leads.');
    }
    setDbError(null);
    const { error } = await supabase.rpc('reassign_lead_with_reason', {
      p_lead_id: leadId,
      p_new_counsellor_id: newCounsellorId,
      p_reason: reason.trim(),
    });
    if (error) {
      setDbError(error.message);
      throw new Error(error.message);
    }
    await refreshData();
  };

  const recordLeadFollowUpActivity: CRMContextValue['recordLeadFollowUpActivity'] = async (
    input
  ) => {
    if (!permissions.canEdit('leads')) {
      throw new Error('Permission denied: you do not have permission to record follow-ups.');
    }

    const dedupeKey = [
      input.leadId,
      input.activityDate,
      input.activityTime.trim(),
      input.type,
      input.remarks.trim().toLowerCase(),
      input.outcome.trim().toLowerCase(),
      input.newStage,
    ].join('::');

    if (inFlightFollowUpKeysRef.current.has(dedupeKey)) {
      throw new Error('Follow-up activity is already being saved.');
    }

    const duplicateActivity =
      !input.followUpId && (input.status ?? 'Completed') === 'Completed'
        ? findDuplicateFollowUpActivity(followUps, input)
        : undefined;
    if (duplicateActivity) {
      throw new Error(
        'Duplicate follow-up prevented: this exact activity has already been recorded for this lead.'
      );
    }

    inFlightFollowUpKeysRef.current.add(dedupeKey);
    setDbError(null);
    try {
      const { data, error } = await supabase.rpc('record_lead_followup_activity', {
        p_lead_id: input.leadId,
        p_activity_date: input.activityDate,
        p_activity_time: input.activityTime,
        p_type: input.type,
        p_remarks: input.remarks.trim(),
        p_outcome: input.outcome.trim(),
        p_new_stage: input.newStage,
        p_next_follow_up_date: input.nextFollowUpDate || null,
        p_next_follow_up_time: input.nextFollowUpTime || null,
        p_lost_reason: input.lostReason || null,
        p_lost_notes: input.lostNotes?.trim() || null,
        p_status: input.status ?? 'Completed',
        p_follow_up_id: input.followUpId ?? null,
      });

      if (error || !data) {
        const msg = error?.message ?? 'Failed to record follow-up activity.';
        setDbError(msg);
        throw new Error(msg);
      }

      if (input.newStage === 'Converted') {
        const existingLead = leads.find((l) => l.id === input.leadId);
        if (existingLead && !existingLead.convertedCustomerId) {
          const match = findMatchingCustomerForLead(existingLead);
          const { error: convError } = await supabase.rpc('convert_lead_to_client', {
            p_lead_id: input.leadId,
            p_link_client_id: match?.id ?? null,
            p_force: true,
          });
          if (convError) {
            setDbError(convError.message);
            throw new Error(convError.message);
          }
        }
      }

      await refreshData();
      return mapFollowUp(data as DbFollowUpRow, counsellors);
    } finally {
      inFlightFollowUpKeysRef.current.delete(dedupeKey);
    }
  };

  const deleteLead = async (id: string): Promise<void> => {
    if (!permissions.canDelete('leads')) {
      throw new Error('Permission denied: you do not have access to delete leads.');
    }
    setDbError(null);
    const target = leads.find((l) => l.id === id);
    const { error } = await supabase.from('leads').delete().eq('id', id);
    if (error) {
      setDbError(error.message);
      throw new Error(error.message);
    }
    if (target) {
      await logActivity({
        entityType: 'lead',
        entityId: id,
        title: 'Lead Removed',
        description: `Deleted lead record for ${target.fullName}.`,
      });
    }
    await refreshData();
  };

  const findMatchingCustomerForLead = (lead: Lead): Customer | null => {
    const byLeadId = customers.find((c) => c.sourceLeadId === lead.id);
    if (byLeadId) return byLeadId;
    const emailLower = normalizeEmail(lead.email);
    const normPhone = normalizePhoneNumber(lead.phone);
    return (
      customers.find((c) => {
        if (c.sourceLeadId && c.sourceLeadId !== lead.id) return false;
        const emailMatches = Boolean(emailLower && normalizeEmail(c.email) === emailLower);
        const phoneMatches = Boolean(
          normPhone.length >= 6 && normalizePhoneNumber(c.phone) === normPhone
        );
        return emailMatches || phoneMatches;
      }) ?? null
    );
  };

  const convertLeadToCustomer = async (
    leadId: string,
    options?: { linkCustomerId?: string; force?: boolean }
  ): Promise<Customer | null> => {
    if (inFlightConversionIdsRef.current.has(leadId)) {
      throw new Error('Lead conversion is already in progress.');
    }

    const targetLead = leads.find((l) => l.id === leadId);
    if (targetLead) {
      const existingConverted =
        (targetLead.convertedCustomerId
          ? customers.find((c) => c.id === targetLead.convertedCustomerId)
          : undefined) ?? customers.find((c) => c.sourceLeadId === leadId);
      if (existingConverted) {
        return existingConverted;
      }
      if (
        !targetLead.fullName?.trim() ||
        !targetLead.phone?.trim() ||
        !targetLead.interestedDestination?.trim() ||
        !targetLead.interestedVisaType?.trim()
      ) {
        throw new Error(
          'Lead is missing required fields (Full Name, Phone, Destination, or Visa Category).'
        );
      }
    }

    inFlightConversionIdsRef.current.add(leadId);
    setDbError(null);
    try {
      const { data: clientId, error } = await supabase.rpc('convert_lead_to_client', {
        p_lead_id: leadId,
        p_link_client_id: options?.linkCustomerId ?? null,
        p_force: Boolean(options?.force),
      });

      if (error || !clientId) {
        const msg = error?.message ?? 'Unable to convert lead to client.';
        setDbError(msg);
        throw new Error(msg);
      }

      const { data: clientRow } = await supabase
        .from('clients')
        .select('*')
        .eq('id', clientId)
        .maybeSingle<DbClientRow>();

      await refreshData();
      if (clientRow) {
        return mapClient(clientRow, new Map());
      }

      // If caller converted a lead without clients.view permission, RLS hides SELECT on clients;
      // return minimal confirmation object so UI does not stay silent after successful conversion.
      return {
        id: String(clientId),
        customerCode: 'Created',
        sourceLeadId: leadId,
        fullName: targetLead?.fullName ?? 'Converted Client',
        email: targetLead?.email ?? '',
        phone: targetLead?.phone ?? '',
        dateOfBirth: '',
        nationality: '',
        passportNumber: '',
        currentCity: targetLead?.currentCity ?? '',
        interestedDestination: targetLead?.interestedDestination ?? '',
        visaCategory: targetLead?.interestedVisaType ?? '',
        assignedCounsellorId: targetLead?.assignedCounsellorId ?? '',
        status: 'Active',
        joinedDate: todayISO(),
        notes: targetLead?.notes ?? '',
      };
    } finally {
      inFlightConversionIdsRef.current.delete(leadId);
    }
  };

  const addCustomer = async (
    input: Omit<Customer, 'id' | 'customerCode' | 'joinedDate'> & { customerCode?: string }
  ): Promise<Customer> => {
    setDbError(null);
    const standardizedPhone = toE164PhoneNumber(input.phone);
    if (!isValidClientPhoneNumber(standardizedPhone)) {
      throw new Error(CLIENT_PHONE_VALIDATION_MESSAGE);
    }
    const localDuplicate = findCrossEntityContactDuplicates(
      { email: input.email, phone: standardizedPhone },
      leads,
      customers,
      { excludeLeadId: input.sourceLeadId || undefined }
    );
    const localDuplicateMessage = firstDuplicateErrorMessage(localDuplicate);
    if (localDuplicateMessage) {
      throw new Error(localDuplicateMessage);
    }

    const remoteDuplicate = await checkRemoteContactDuplicate(supabase, {
      email: input.email,
      phone: standardizedPhone,
      excludeLeadId: input.sourceLeadId || undefined,
    });
    const remoteDuplicateMessage = firstDuplicateErrorMessage(remoteDuplicate);
    if (remoteDuplicateMessage) {
      throw new Error(remoteDuplicateMessage);
    }
    const code = input.customerCode?.trim() || '';
    const defaultStep =
      settings.immigrationJourney.find((s) => s.enabled)?.title ??
      'Counselling and Consultation';
    const assignedCounsellorId = permissions.isCounsellor
      ? session.counsellorId || null
      : input.assignedCounsellorId || null;

    const { data, error } = await supabase
      .from('clients')
      .insert({
        client_code: code,
        source_lead_id: input.sourceLeadId ?? null,
        full_name: input.fullName,
        email: input.email?.trim() || null,
        phone: standardizedPhone,
        date_of_birth: input.dateOfBirth || null,
        age: input.age ?? null,
        experience_level: input.experienceLevel || null,
        highest_qualification: input.highestQualification || null,
        nationality: input.nationality?.trim() || null,
        passport_number: input.passportNumber?.trim() || null,
        current_city: input.currentCity?.trim() || null,
        interested_destination: input.interestedDestination,
        visa_category: input.visaCategory,
        service_category: input.serviceCategory || null,
        service_subcategory: input.serviceSubcategory || null,
        service_details: input.serviceDetails ?? {},
        journey_step: input.journeyStep || defaultStep,
        assigned_counsellor_id: assignedCounsellorId,
        status: input.status || 'Active',
        joined_date: todayISO(),
        notes: input.notes?.trim() || null,
        created_by: session.userId || null,
      })
      .select()
      .single<DbClientRow>();

    if (error || !data) {
      const msg = error?.message ?? 'Failed to register client.';
      setDbError(msg);
      throw new Error(msg);
    }

    await logActivity({
      entityType: 'customer',
      entityId: data.id,
      clientId: data.id,
      title: 'Client Registered',
      description: `${data.full_name} (${data.client_code}) registered for ${data.interested_destination}.`,
    });

    await refreshData();
    return mapClient(data, new Map());
  };

  const updateCustomer = async (id: string, input: Partial<Customer>): Promise<void> => {
    setDbError(null);
    const target = customers.find((c) => c.id === id);
    if (!target) return;

    if (input.phone !== undefined && !isValidClientPhoneNumber(input.phone)) {
      throw new Error(CLIENT_PHONE_VALIDATION_MESSAGE);
    }

    const checkPhone =
      input.phone !== undefined &&
      normalizePhoneNumber(input.phone) !== normalizePhoneNumber(target.phone);
    const checkEmail =
      input.email !== undefined &&
      Boolean(normalizeEmail(input.email)) &&
      normalizeEmail(input.email) !== normalizeEmail(target.email);

    if (checkPhone || checkEmail) {
      const localDuplicate = findCrossEntityContactDuplicates(
        {
          email: checkEmail ? input.email : undefined,
          phone: checkPhone ? input.phone : undefined,
        },
        leads,
        customers,
        {
          excludeCustomerId: id,
          excludeLeadId: target.sourceLeadId || undefined,
        }
      );
      const localDuplicateMessage = firstDuplicateErrorMessage(localDuplicate);
      if (localDuplicateMessage) {
        throw new Error(localDuplicateMessage);
      }

      const remoteDuplicate = await checkRemoteContactDuplicate(supabase, {
        email: checkEmail ? input.email : undefined,
        phone: checkPhone ? input.phone : undefined,
        excludeCustomerId: id,
        excludeLeadId: target.sourceLeadId || undefined,
      });
      const remoteDuplicateMessage = firstDuplicateErrorMessage(remoteDuplicate);
      if (remoteDuplicateMessage) {
        throw new Error(remoteDuplicateMessage);
      }
    }

    const payload: Record<string, unknown> = {
      ...(input.customerCode !== undefined ? { client_code: input.customerCode } : {}),
      ...(input.fullName !== undefined ? { full_name: input.fullName } : {}),
      ...(input.email !== undefined ? { email: input.email?.trim() || null } : {}),
      ...(input.phone !== undefined ? { phone: toE164PhoneNumber(input.phone) } : {}),
      ...(input.dateOfBirth !== undefined
        ? { date_of_birth: input.dateOfBirth || null }
        : {}),
      ...(input.age !== undefined ? { age: input.age ?? null } : {}),
      ...(input.experienceLevel !== undefined
        ? { experience_level: input.experienceLevel || null }
        : {}),
      ...(input.highestQualification !== undefined
        ? { highest_qualification: input.highestQualification || null }
        : {}),
      ...(input.nationality !== undefined
        ? { nationality: input.nationality?.trim() || null }
        : {}),
      ...(input.passportNumber !== undefined
        ? { passport_number: input.passportNumber?.trim() || null }
        : {}),
      ...(input.currentCity !== undefined
        ? { current_city: input.currentCity?.trim() || null }
        : {}),
      ...(input.interestedDestination !== undefined
        ? { interested_destination: input.interestedDestination }
        : {}),
      ...(input.visaCategory !== undefined ? { visa_category: input.visaCategory } : {}),
      ...(input.serviceCategory !== undefined
        ? { service_category: input.serviceCategory || null }
        : {}),
      ...(input.serviceSubcategory !== undefined
        ? { service_subcategory: input.serviceSubcategory || null }
        : {}),
      ...(input.serviceDetails !== undefined
        ? { service_details: input.serviceDetails ?? {} }
        : {}),
      ...(input.journeyStep !== undefined ? { journey_step: input.journeyStep || null } : {}),
      ...(input.status !== undefined ? { status: input.status || null } : {}),
      ...(input.notes !== undefined ? { notes: input.notes?.trim() || null } : {}),
    };

    if (permissions.canReassignRecords && input.assignedCounsellorId !== undefined) {
      payload.assigned_counsellor_id = input.assignedCounsellorId || null;
    }

    const { error } = await supabase.from('clients').update(payload).eq('id', id);
    if (error) {
      setDbError(error.message);
      throw new Error(error.message);
    }

    const isReassigned =
      permissions.canReassignRecords &&
      input.assignedCounsellorId !== undefined &&
      input.assignedCounsellorId !== target.assignedCounsellorId;

    await logActivity({
      entityType: 'customer',
      entityId: id,
      clientId: id,
      title: isReassigned ? 'Client Employee Reassigned' : 'Client Profile Updated',
      description: isReassigned
        ? `${input.fullName ?? target.fullName} (${target.customerCode}) reassigned from ${getCounsellorName(target.assignedCounsellorId)} to ${getCounsellorName(input.assignedCounsellorId ?? '')}.`
        : `Updated details for ${input.fullName ?? target.fullName} (${target.customerCode}).`,
    });

    await refreshData();
  };

  const deleteCustomer = async (id: string): Promise<void> => {
    if (!permissions.canDelete('clients')) {
      throw new Error('Permission denied: you do not have access to delete clients.');
    }
    setDbError(null);
    const target = customers.find((c) => c.id === id);
    const { error } = await supabase.from('clients').delete().eq('id', id);
    if (error) {
      setDbError(error.message);
      throw new Error(error.message);
    }
    if (target) {
      await logActivity({
        entityType: 'customer',
        entityId: id,
        title: 'Client Removed',
        description: `Deleted client profile ${target.fullName} (${target.customerCode}).`,
      });
    }
    await refreshData();
  };

  const addCounsellor = async (input: CounsellorMutationInput): Promise<Counsellor> => {
    setDbError(null);
    const standardizedPhone = toE164PhoneNumber(input.phone);
    const empPhoneErr = validateEmployeePhoneNumber(standardizedPhone);
    if (empPhoneErr) {
      throw new Error(empPhoneErr);
    }
    const existingDup = findDuplicateCounsellor(
      {
        phone: standardizedPhone,
        email: input.email,
        loginEmail: input.enableLogin ? input.loginEmail || input.email : undefined,
      },
      counsellors
    );
    if (existingDup) {
      throw new Error(
        formatContactDuplicateError(existingDup.matchedBy, {
          entityType: 'Employee',
          fullName: existingDup.counsellor.name,
          id: existingDup.counsellor.id,
          clientCode: existingDup.counsellor.account?.accountId ?? null,
        })
      );
    }
    const remoteDup = await checkRemoteEmployeeDuplicate(supabase, {
      email: input.email,
      loginEmail: input.enableLogin ? input.loginEmail || input.email : undefined,
      phone: standardizedPhone,
    });
    if (remoteDup.emailMatch) {
      throw new Error(formatContactDuplicateError('email', remoteDup.emailMatch));
    }
    if (remoteDup.loginEmailMatch) {
      throw new Error(formatContactDuplicateError('loginEmail', remoteDup.loginEmailMatch));
    }
    if (remoteDup.phoneMatch) {
      throw new Error(formatContactDuplicateError('phone', remoteDup.phoneMatch));
    }
    const res = await fetch('/api/admin/employees', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...input, phone: standardizedPhone }),
    });
    const json = await res.json();
    if (!res.ok) {
      const msg = json.error || 'Failed to add employee.';
      setDbError(msg);
      throw new Error(msg);
    }
    await refreshData();
    return mapCounsellor(json.counsellor as DbCounsellorRow);
  };

  const updateCounsellor = async (
    id: string,
    input: Partial<CounsellorMutationInput>
  ): Promise<void> => {
    setDbError(null);
    const target = counsellors.find((c) => c.id === id);
    const standardizedPhone =
      input.phone !== undefined ? toE164PhoneNumber(input.phone) : undefined;
    if (target) {
      if (standardizedPhone !== undefined) {
        const empPhoneErr = validateEmployeePhoneNumber(standardizedPhone);
        if (empPhoneErr) {
          throw new Error(empPhoneErr);
        }
        if (normalizePhoneNumber(standardizedPhone) !== normalizePhoneNumber(target.phone)) {
          const dup = findDuplicateCounsellor({ phone: standardizedPhone }, counsellors, id);
          if (dup) {
            throw new Error(
              formatContactDuplicateError('phone', {
                entityType: 'Employee',
                fullName: dup.counsellor.name,
                id: dup.counsellor.id,
                clientCode: dup.counsellor.account?.accountId ?? null,
              })
            );
          }
          const remoteDup = await checkRemoteEmployeeDuplicate(supabase, {
            phone: standardizedPhone,
            excludeCounsellorId: id,
          });
          if (remoteDup.phoneMatch) {
            throw new Error(formatContactDuplicateError('phone', remoteDup.phoneMatch));
          }
        }
      }
      if (
        input.email !== undefined &&
        normalizeEmail(input.email) &&
        normalizeEmail(input.email) !== normalizeEmail(target.email)
      ) {
        const dup = findDuplicateCounsellor({ email: input.email }, counsellors, id);
        if (dup) {
          throw new Error(
            formatContactDuplicateError('email', {
              entityType: 'Employee',
              fullName: dup.counsellor.name,
              id: dup.counsellor.id,
              clientCode: dup.counsellor.account?.accountId ?? null,
            })
          );
        }
        const remoteDup = await checkRemoteEmployeeDuplicate(supabase, {
          email: input.email,
          excludeCounsellorId: id,
        });
        if (remoteDup.emailMatch) {
          throw new Error(formatContactDuplicateError('email', remoteDup.emailMatch));
        }
      }
    }
    const res = await fetch('/api/admin/employees', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id,
        ...input,
        ...(standardizedPhone !== undefined ? { phone: standardizedPhone } : {}),
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      const msg = json.error || 'Failed to update employee.';
      setDbError(msg);
      throw new Error(msg);
    }
    await refreshData();
  };

  const deleteCounsellor = async (id: string): Promise<void> => {
    setDbError(null);
    const res = await fetch(`/api/admin/employees?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    const json = await res.json();
    if (!res.ok) {
      const msg = json.error || 'Failed to delete employee.';
      setDbError(msg);
      throw new Error(msg);
    }
    await refreshData();
  };

  const assignLeadToCounsellor = async (
    leadId: string,
    counsellorId: string
  ): Promise<void> => {
    if (!permissions.canAssignLeads) return;
    await updateLead(leadId, { assignedCounsellorId: counsellorId });
  };

  const assignCustomerToCounsellor = async (
    customerId: string,
    counsellorId: string
  ): Promise<void> => {
    if (!permissions.canReassignRecords) return;
    await updateCustomer(customerId, { assignedCounsellorId: counsellorId });
  };

  const deactivateCounsellorAccess = async (counsellorId: string): Promise<void> => {
    await updateCounsellor(counsellorId, { status: 'Inactive', enableLogin: false });
  };

  const reactivateCounsellorAccess = async (counsellorId: string): Promise<void> => {
    await updateCounsellor(counsellorId, { status: 'Active', enableLogin: true });
  };

  const reassignCounsellorCaseload = async (
    fromCounsellorId: string,
    toCounsellorId: string,
    options: { includeLeads: boolean; includeCustomers: boolean; note?: string }
  ): Promise<{ movedLeads: number; movedCustomers: number }> => {
    setDbError(null);
    const { data, error } = await supabase.rpc('reassign_counsellor_caseload', {
      p_from_counsellor_id: fromCounsellorId,
      p_to_counsellor_id: toCounsellorId,
      p_include_leads: options.includeLeads,
      p_include_clients: options.includeCustomers,
      p_note: options.note?.trim() || null,
    });
    if (error) {
      setDbError(error.message);
      throw new Error(error.message);
    }
    await refreshData();
    return {
      movedLeads: Number(data?.movedLeads ?? 0),
      movedCustomers: Number(data?.movedCustomers ?? 0),
    };
  };

  const addQuotation = async (
    input: Omit<
      Quotation,
      'id' | 'quotationNumber' | 'totalAmount' | 'createdAt' | 'updatedAt'
    > & { quotationNumber?: string }
  ): Promise<Quotation> => {
    setDbError(null);
    const today = todayISO();

    const { data, error } = await supabase
      .rpc('create_quotation_auto', {
        p_subject_type: input.subjectType,
        p_lead_id: input.subjectType === 'Lead' ? input.subjectId : null,
        p_client_id: input.subjectType === 'Customer' ? input.subjectId : null,
        p_subject_name: input.subjectName,
        p_subject_email: input.subjectEmail ?? null,
        p_subject_phone: input.subjectPhone ?? null,
        p_destination_country: input.destinationCountry,
        p_visa_category: input.visaCategory,
        p_service_category: input.serviceCategory,
        p_service_description: input.serviceDescription,
        p_consultancy_fee: input.consultancyFee,
        p_additional_charges: input.additionalCharges,
        p_discount: input.discount,
        p_created_date: input.createdDate || today,
        p_expiry_date: input.expiryDate,
        p_status: input.status,
        p_notes: input.notes ?? '',
      })
      .single<DbQuotationRow>();

    if (error || !data) {
      const msg = error?.message ?? 'Failed to create quotation.';
      setDbError(msg);
      throw new Error(msg);
    }

    await refreshData();
    return mapQuotation(data, invoices);
  };

  const updateQuotation = async (id: string, input: Partial<Quotation>): Promise<void> => {
    setDbError(null);
    const target = quotations.find((q) => q.id === id);
    if (!target) return;
    const fee = input.consultancyFee ?? target.consultancyFee;
    const charges = input.additionalCharges ?? target.additionalCharges;
    const discount = input.discount ?? target.discount;
    const totalAmount = Math.max(0, Number((fee + charges - discount).toFixed(2)));
    const nextSubjectType = input.subjectType ?? target.subjectType;
    const nextSubjectId = input.subjectId ?? target.subjectId;

    const { error } = await supabase
      .from('quotations')
      .update({
        subject_type: nextSubjectType,
        lead_id: nextSubjectType === 'Lead' ? nextSubjectId : null,
        client_id: nextSubjectType === 'Customer' ? nextSubjectId : null,
        ...(input.subjectName !== undefined ? { subject_name: input.subjectName } : {}),
        ...(input.subjectEmail !== undefined ? { subject_email: input.subjectEmail || null } : {}),
        ...(input.subjectPhone !== undefined ? { subject_phone: input.subjectPhone || null } : {}),
        ...(input.destinationCountry !== undefined
          ? { destination_country: input.destinationCountry }
          : {}),
        ...(input.visaCategory !== undefined ? { visa_category: input.visaCategory } : {}),
        ...(input.serviceCategory !== undefined
          ? { service_category: input.serviceCategory }
          : {}),
        ...(input.serviceDescription !== undefined
          ? { service_description: input.serviceDescription }
          : {}),
        consultancy_fee: fee,
        additional_charges: charges,
        discount,
        total_amount: totalAmount,
        ...(input.createdDate !== undefined ? { created_date: input.createdDate } : {}),
        ...(input.expiryDate !== undefined ? { expiry_date: input.expiryDate } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
      })
      .eq('id', id);

    if (error) {
      setDbError(error.message);
      throw new Error(error.message);
    }

    await logActivity({
      entityType: 'quotation',
      entityId: id,
      leadId: nextSubjectType === 'Lead' ? nextSubjectId : undefined,
      clientId: nextSubjectType === 'Customer' ? nextSubjectId : undefined,
      title: 'Quotation Updated',
      description: `Updated ${target.quotationNumber} for ${input.subjectName ?? target.subjectName} (${input.status ?? target.status}).`,
    });

    await refreshData();
  };

  const deleteQuotation = async (id: string): Promise<void> => {
    if (!permissions.canDelete('quotations')) {
      throw new Error('Permission denied: you do not have access to delete quotations.');
    }
    setDbError(null);
    const target = quotations.find((q) => q.id === id);
    const { error } = await supabase.from('quotations').delete().eq('id', id);
    if (error) {
      setDbError(error.message);
      throw new Error(error.message);
    }
    if (target) {
      await logActivity({
        entityType: 'quotation',
        entityId: id,
        title: 'Quotation Deleted',
        description: `Removed quotation ${target.quotationNumber} (${target.subjectName}).`,
      });
    }
    await refreshData();
  };

  const convertQuotationToInvoice = async (quotationId: string): Promise<Invoice | null> => {
    if (!permissions.canConvertQuotationToInvoice) return null;
    setDbError(null);

    const quotation = quotations.find((q) => q.id === quotationId);
    if (!quotation || quotation.status !== 'Accepted') return null;

    const existingInvoice =
      (quotation.convertedInvoiceId
        ? invoices.find((inv) => inv.id === quotation.convertedInvoiceId)
        : undefined) ?? invoices.find((inv) => inv.sourceQuotationId === quotationId);

    if (existingInvoice) return existingInvoice;

    let resolvedCustomer: Customer | null = null;
    if (quotation.subjectType === 'Customer') {
      resolvedCustomer = customers.find((c) => c.id === quotation.subjectId) ?? null;
    } else {
      const linkedLead = leads.find((l) => l.id === quotation.subjectId);
      if (linkedLead) {
        const matchingCustomer = findMatchingCustomerForLead(linkedLead);
        resolvedCustomer = await convertLeadToCustomer(linkedLead.id, {
          linkCustomerId: matchingCustomer?.id,
          force: true,
        });
      }
    }

    if (!resolvedCustomer) {
      throw new Error('Could not resolve a Client record for this quotation.');
    }

    const today = todayISO();
    const dueDate = addDaysISO(today, settings.application.invoiceDueDays || 14);

    const { data: createdRow, error: invError } = await supabase
      .rpc('create_invoice_auto', {
        p_client_id: resolvedCustomer.id,
        p_source_quotation_id: quotation.id,
        p_service_category: quotation.serviceCategory,
        p_service_description: `${quotation.serviceCategory} — ${quotation.visaCategory} (${quotation.destinationCountry})${
          quotation.serviceDescription ? `: ${quotation.serviceDescription}` : ''
        }`,
        p_invoice_date: today,
        p_due_date: dueDate,
        p_total_amount: quotation.totalAmount,
        p_amount_paid: 0,
        p_status: 'Pending',
        p_notes:
          quotation.notes || `Generated from accepted quotation ${quotation.quotationNumber}.`,
      })
      .single<DbInvoiceRow>();

    if (invError || !createdRow) {
      const msg = invError?.message ?? 'Failed to convert quotation into invoice.';
      setDbError(msg);
      throw new Error(msg);
    }

    await refreshData();
    return mapInvoice(createdRow, [resolvedCustomer], [], new Map());
  };

  const addInvoice = async (
    input: Omit<
      Invoice,
      'id' | 'invoiceNumber' | 'amountPaid' | 'balanceDue' | 'paymentHistory' | 'createdAt' | 'updatedAt'
    > & {
      invoiceNumber?: string;
      amountPaid?: number;
      paymentHistory?: InvoicePaymentRecord[];
    }
  ): Promise<Invoice> => {
    if (!permissions.canCreate('invoices')) {
      throw new Error('Permission denied: you do not have access to create invoices.');
    }
    setDbError(null);
    const today = todayISO();

    const { data, error } = await supabase
      .rpc('create_invoice_auto', {
        p_client_id: input.customerId,
        p_source_quotation_id: input.sourceQuotationId || null,
        p_service_category: input.serviceCategory ?? null,
        p_service_description: input.serviceDescription,
        p_invoice_date: input.invoiceDate || today,
        p_due_date: input.dueDate,
        p_total_amount: input.totalAmount,
        p_amount_paid: input.amountPaid ?? 0,
        p_status: input.status ?? 'Pending',
        p_notes: input.notes ?? '',
      })
      .single<DbInvoiceRow>();

    if (error || !data) {
      const msg = error?.message ?? 'Failed to create invoice.';
      setDbError(msg);
      throw new Error(msg);
    }

    await refreshData();
    return mapInvoice(data, customers, [], new Map());
  };

  const updateInvoice = async (id: string, input: Partial<Invoice>): Promise<void> => {
    if (!permissions.canEdit('invoices')) {
      throw new Error('Permission denied: you do not have access to edit invoices.');
    }
    setDbError(null);
    const target = invoices.find((i) => i.id === id);
    if (!target) return;

    const totalAmount = Math.max(
      0,
      Number((input.totalAmount ?? target.totalAmount).toFixed(2))
    );
    const amountPaid = Math.min(
      totalAmount,
      Math.max(0, Number((input.amountPaid ?? target.amountPaid).toFixed(2)))
    );
    const balanceDue = Math.max(0, Number((totalAmount - amountPaid).toFixed(2)));
    const dueDate = input.dueDate ?? target.dueDate;
    const status = computeInvoiceStatus(
      totalAmount,
      amountPaid,
      dueDate,
      input.status ?? target.status
    );

    const { error } = await supabase
      .from('invoices')
      .update({
        ...(input.customerId !== undefined ? { client_id: input.customerId } : {}),
        ...(input.sourceQuotationId !== undefined
          ? { source_quotation_id: input.sourceQuotationId || null }
          : {}),
        ...(input.serviceCategory !== undefined
          ? { service_category: input.serviceCategory || null }
          : {}),
        ...(input.serviceDescription !== undefined
          ? { service_description: input.serviceDescription }
          : {}),
        ...(input.invoiceDate !== undefined ? { invoice_date: input.invoiceDate } : {}),
        due_date: dueDate,
        total_amount: totalAmount,
        amount_paid: amountPaid,
        balance_due: balanceDue,
        status,
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
      })
      .eq('id', id);

    if (error) {
      setDbError(error.message);
      throw new Error(error.message);
    }

    await logActivity({
      entityType: 'invoice',
      entityId: id,
      clientId: input.customerId ?? target.customerId,
      title: 'Invoice Updated',
      description: `Updated ${target.invoiceNumber} for ${input.customerName ?? target.customerName}.`,
    });

    await refreshData();
  };

  const deleteInvoice = async (id: string): Promise<void> => {
    if (!permissions.canDelete('invoices')) {
      throw new Error('Permission denied: you do not have access to delete invoices.');
    }
    setDbError(null);
    const target = invoices.find((i) => i.id === id);
    const { error } = await supabase.from('invoices').delete().eq('id', id);
    if (error) {
      setDbError(error.message);
      throw new Error(error.message);
    }
    if (target) {
      await logActivity({
        entityType: 'invoice',
        entityId: id,
        title: 'Invoice Deleted',
        description: `Removed invoice ${target.invoiceNumber} (${target.customerName}).`,
      });
    }
    await refreshData();
  };

  const recordInvoicePayment = async (
    invoiceId: string,
    payment: Omit<InvoicePaymentRecord, 'id'>
  ): Promise<Invoice | null> => {
    if (!permissions.canEdit('invoices')) {
      throw new Error('Permission denied: you do not have access to record invoice payments.');
    }
    setDbError(null);
    const { data, error } = await supabase.rpc('record_invoice_payment', {
      p_invoice_id: invoiceId,
      p_amount: payment.amount,
      p_payment_date: payment.paymentDate,
      p_method: payment.method,
      p_reference: payment.reference ?? null,
      p_notes: payment.notes ?? null,
    });
    if (error) {
      setDbError(error.message);
      throw new Error(error.message);
    }
    await refreshData();
    return data ? mapInvoice(data as DbInvoiceRow, customers, [], new Map()) : null;
  };

  const addAppointment = async (input: Omit<Appointment, 'id'>): Promise<Appointment> => {
    setDbError(null);
    const counsellorId = permissions.isCounsellor
      ? session.counsellorId || input.counsellorId
      : input.counsellorId;

    const { data, error } = await supabase
      .from('appointments')
      .insert({
        client_id: input.customerId,
        counsellor_id: counsellorId,
        appointment_date: input.date,
        appointment_time: input.time,
        type: input.type,
        location_or_link: input.locationOrLink,
        status: input.status,
        notes: input.notes ?? '',
        created_by: session.userId || null,
      })
      .select()
      .single<DbAppointmentRow>();

    if (error || !data) {
      const msg = error?.message ?? 'Failed to schedule appointment.';
      setDbError(msg);
      throw new Error(msg);
    }

    await logActivity({
      entityType: 'appointment',
      entityId: data.id,
      clientId: data.client_id,
      title: 'Appointment Scheduled',
      description: `${data.type} for ${input.customerName} on ${data.appointment_date} at ${data.appointment_time}.`,
    });

    await refreshData();
    return mapAppointment(data, customers, counsellors);
  };

  const updateAppointment = async (
    id: string,
    input: Partial<Appointment>
  ): Promise<void> => {
    setDbError(null);
    const target = appointments.find((a) => a.id === id);
    if (!target) return;

    const payload: Record<string, unknown> = {
      ...(input.customerId !== undefined ? { client_id: input.customerId } : {}),
      ...(permissions.isAdmin && input.counsellorId !== undefined
        ? { counsellor_id: input.counsellorId }
        : {}),
      ...(input.date !== undefined ? { appointment_date: input.date } : {}),
      ...(input.time !== undefined ? { appointment_time: input.time } : {}),
      ...(input.type !== undefined ? { type: input.type } : {}),
      ...(input.locationOrLink !== undefined
        ? { location_or_link: input.locationOrLink }
        : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
    };

    const { error } = await supabase.from('appointments').update(payload).eq('id', id);
    if (error) {
      setDbError(error.message);
      throw new Error(error.message);
    }

    await logActivity({
      entityType: 'appointment',
      entityId: id,
      clientId: input.customerId ?? target.customerId,
      title: 'Appointment Updated',
      description: `Updated ${target.type} for ${input.customerName ?? target.customerName}.`,
    });

    await refreshData();
  };

  const cancelAppointment = async (id: string): Promise<void> => {
    setDbError(null);
    const target = appointments.find((a) => a.id === id);
    const { error } = await supabase
      .from('appointments')
      .update({ status: 'Cancelled' })
      .eq('id', id);
    if (error) {
      setDbError(error.message);
      throw new Error(error.message);
    }
    if (target) {
      await logActivity({
        entityType: 'appointment',
        entityId: id,
        clientId: target.customerId,
        title: 'Appointment Cancelled',
        description: `Cancelled ${target.type} for ${target.customerName} (${target.date}).`,
      });
    }
    await refreshData();
  };

  const deleteAppointment = async (id: string): Promise<void> => {
    if (!permissions.canDelete('appointments')) {
      throw new Error('Permission denied: you do not have access to delete appointments.');
    }
    setDbError(null);
    const target = appointments.find((a) => a.id === id);
    const { error } = await supabase.from('appointments').delete().eq('id', id);
    if (error) {
      setDbError(error.message);
      throw new Error(error.message);
    }
    if (target) {
      await logActivity({
        entityType: 'appointment',
        entityId: id,
        title: 'Appointment Removed',
        description: `Removed appointment for ${target.customerName} (${target.date}).`,
      });
    }
    await refreshData();
  };

  const syncLeadNextFollowUp = useCallback(
    async (leadId: string) => {
      const { data: openRows } = await supabase
        .from('follow_ups')
        .select('follow_up_date, follow_up_time')
        .eq('lead_id', leadId)
        .neq('status', 'Completed')
        .order('follow_up_date', { ascending: true })
        .limit(1);
      const nextDate = openRows?.[0]?.follow_up_date ?? null;
      const nextTime = openRows?.[0]?.follow_up_time ?? null;
      await supabase
        .from('leads')
        .update({ next_follow_up_at: nextDate, next_follow_up_time: nextTime })
        .eq('id', leadId);
    },
    [supabase]
  );

  const addFollowUp = async (input: Omit<FollowUp, 'id'>): Promise<FollowUp> => {
    setDbError(null);
    const isLead = input.subjectType === 'Lead';
    const canAssignFollowUp = isLead
      ? permissions.canAssignLeads
      : permissions.canReassignRecords;
    const counsellorId = canAssignFollowUp
      ? input.assignedCounsellorId || null
      : session.counsellorId || null;
    const leadId = isLead ? input.leadId ?? input.subjectId : null;
    const clientId = !isLead ? input.subjectId : null;

    const { data, error } = await supabase
      .from('follow_ups')
      .insert({
        subject_type: input.subjectType,
        lead_id: leadId,
        client_id: clientId,
        subject_name: input.subjectName,
        assigned_counsellor_id: counsellorId,
        follow_up_date: input.followUpDate,
        follow_up_time: input.followUpTime || null,
        type: input.type,
        notes: input.notes,
        status: input.status,
        created_by: session.userId || null,
      })
      .select()
      .single<DbFollowUpRow>();

    if (error || !data) {
      const msg = error?.message ?? 'Failed to add follow-up.';
      setDbError(msg);
      throw new Error(msg);
    }

    if (leadId) await syncLeadNextFollowUp(leadId);

    await logActivity({
      entityType: isLead ? 'lead' : 'customer',
      entityId: input.subjectId,
      leadId: leadId ?? undefined,
      clientId: clientId ?? undefined,
      title: 'Follow-up Scheduled',
      description: `${data.type} scheduled for ${data.subject_name} on ${data.follow_up_date}${data.follow_up_time ? ` at ${data.follow_up_time}` : ''}.`,
    });

    await refreshData();
    return mapFollowUp(data, counsellors);
  };

  const updateFollowUp = async (id: string, input: Partial<FollowUp>): Promise<void> => {
    setDbError(null);
    const existing = followUps.find((f) => f.id === id);
    const canAssignFollowUp =
      existing?.subjectType === 'Lead'
        ? permissions.canAssignLeads
        : permissions.canReassignRecords;
    const payload: Record<string, unknown> = {
      ...(input.followUpDate !== undefined ? { follow_up_date: input.followUpDate } : {}),
      ...(input.followUpTime !== undefined
        ? { follow_up_time: input.followUpTime || null }
        : {}),
      ...(input.type !== undefined ? { type: input.type } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(canAssignFollowUp && input.assignedCounsellorId !== undefined
        ? { assigned_counsellor_id: input.assignedCounsellorId || null }
        : {}),
    };

    const { error } = await supabase.from('follow_ups').update(payload).eq('id', id);
    if (error) {
      setDbError(error.message);
      throw new Error(error.message);
    }
    if (existing?.leadId) await syncLeadNextFollowUp(existing.leadId);
    await refreshData();
  };

  const completeFollowUp = async (id: string): Promise<void> => {
    setDbError(null);
    const target = followUps.find((f) => f.id === id);
    const today = todayISO();
    const { error } = await supabase
      .from('follow_ups')
      .update({ status: 'Completed', completed_at: today })
      .eq('id', id);
    if (error) {
      setDbError(error.message);
      throw new Error(error.message);
    }

    if (target) {
      const leadTargetId =
        target.leadId ?? (target.subjectType === 'Lead' ? target.subjectId : '');
      if (leadTargetId) {
        await supabase
          .from('leads')
          .update({ last_contact_date: today })
          .eq('id', leadTargetId);
        await syncLeadNextFollowUp(leadTargetId);
      }

      await logActivity({
        entityType: target.subjectType === 'Lead' ? 'lead' : 'customer',
        entityId: target.subjectId,
        leadId: leadTargetId || undefined,
        clientId: target.subjectType === 'Customer' ? target.subjectId : undefined,
        title: 'Follow-up Completed',
        description: `Completed ${target.type} follow-up with ${target.subjectName}.`,
      });
    }
    await refreshData();
  };

  const deleteFollowUp = async (id: string): Promise<void> => {
    setDbError(null);
    const target = followUps.find((f) => f.id === id);
    const { error } = await supabase.from('follow_ups').delete().eq('id', id);
    if (error) {
      setDbError(error.message);
      throw new Error(error.message);
    }
    if (target) {
      const leadTargetId =
        target.leadId ?? (target.subjectType === 'Lead' ? target.subjectId : '');
      if (leadTargetId) await syncLeadNextFollowUp(leadTargetId);

      await logActivity({
        entityType: target.subjectType === 'Lead' ? 'lead' : 'customer',
        entityId: target.subjectId,
        leadId: leadTargetId || undefined,
        clientId: target.subjectType === 'Customer' ? target.subjectId : undefined,
        title: 'Follow-up Removed',
        description: `Removed follow-up task for ${target.subjectName}.`,
      });
    }
    await refreshData();
  };

  const persistReadNotifications = async (nextIds: string[]) => {
    const trimmedIds = nextIds.slice(-250);
    setReadNotificationIds(trimmedIds);
    if (!session.authenticated || !session.userId) return;
    const { error } = await supabase
      .from('profiles')
      .update({ read_notification_ids: trimmedIds })
      .eq('id', session.userId);
    if (error) {
      setDbError(error.message);
    }
  };

  const markNotificationRead = async (notificationId: string): Promise<void> => {
    if (!notificationId || readNotificationIds.includes(notificationId)) return;
    await persistReadNotifications([...readNotificationIds, notificationId]);
  };

  const markAllNotificationsRead = async (notificationIds: string[]): Promise<void> => {
    const unique = Array.from(new Set([...readNotificationIds, ...notificationIds.filter(Boolean)]));
    if (unique.length === readNotificationIds.length) return;
    await persistReadNotifications(unique);
  };

  const setTheme = async (mode: ThemeMode): Promise<void> => {
    setThemeState(mode);
    applyThemeDOM(mode);
    if (!session.authenticated || !session.userId) return;

    const { error } = await supabase
      .from('profiles')
      .update({ theme_preference: mode })
      .eq('id', session.userId);
    if (error) {
      setDbError(error.message);
    }
  };

  const updateSettings = async (next: AppSettings): Promise<void> => {
    if (!permissions.canAccessAdminSettings) return;
    setDbError(null);
    const sanitized = {
      general: next.general,
      company: next.company,
      notifications: next.notifications,
      display: next.display,
      application: next.application,
      immigrationJourney: next.immigrationJourney,
      serviceCatalog: next.serviceCatalog,
    };
    const { error } = await supabase
      .from('workspace_settings')
      .upsert({ id: 1, settings: sanitized });
    if (error) {
      setDbError(error.message);
      throw new Error(error.message);
    }
    setSettings(mergeSettings(sanitized, theme, session.role));
  };

  const resetSettings = async (): Promise<void> => {
    await updateSettings(defaultSettings);
  };

  const updatePermissionsConfig = async (payload: {
    globalModules?: GlobalModuleAvailability;
    counsellorId?: string;
    permissions?: EmployeePermissionMap;
  }): Promise<void> => {
    if (!permissions.isAdmin) {
      throw new Error('Forbidden: Admin access required.');
    }
    setDbError(null);
    const res = await fetch('/api/admin/permissions', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) {
      const msg = json.error || 'Failed to save permissions.';
      setDbError(msg);
      throw new Error(msg);
    }
    await refreshData();
  };

  const updateDocumentNumbering = async (
    config: Omit<DocumentNumberingConfig, 'nextSequence' | 'lastSequenceYear'>
  ): Promise<DocumentNumberingConfig> => {
    if (!permissions.isAdmin) {
      throw new Error('Forbidden: Admin access required.');
    }
    setDbError(null);
    const res = await fetch('/api/admin/document-numbering', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(config),
    });
    const json = await res.json();
    if (!res.ok) {
      const msg = json.error || 'Failed to save numbering configuration.';
      setDbError(msg);
      throw new Error(msg);
    }
    await refreshData();
    return json.config as DocumentNumberingConfig;
  };

  const signInWithPassword = async (
    email: string,
    password: string
  ): Promise<{ ok: boolean; error?: string }> => {
    setAuthNotice(null);
    setDbError(null);
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (error || !data.user) {
      return { ok: false, error: error?.message ?? 'Invalid login credentials.' };
    }

    // If this was the first confirmed user before any Admin existed, complete initial Admin claim safely
    const { data: hasAdmin } = await supabase.rpc('has_admin_account');
    if (hasAdmin === false) {
      await supabase.rpc('claim_initial_admin', {
        p_full_name: null,
      });
    }

    await loadWorkspaceData(data.user.id);
    return { ok: true };
  };

  const logout = async (reason?: string): Promise<void> => {
    if (reason) setAuthNotice(reason);
    await supabase.auth.signOut();
    resetEmptyState();
  };

  // Safe one-time migration of existing localStorage records into Supabase (Admin only)
  const importLegacyLocalData = async (): Promise<{
    ok: boolean;
    error?: string;
    summary?: string;
  }> => {
    if (!permissions.isAdmin) {
      return { ok: false, error: 'Only Admin can migrate legacy local data.' };
    }
    const legacy = readLegacyLocalCRMData();
    if (!legacy) {
      setHasLegacyLocalData(false);
      return { ok: false, error: 'No localStorage CRM records found.' };
    }

    try {
      const counsellorMap = new Map<string, string>();
      const leadMap = new Map<string, string>();
      const clientMap = new Map<string, string>();
      const quotationMap = new Map<string, string>();

      for (const c of legacy.counsellors) {
        const { data } = await supabase
          .from('counsellors')
          .upsert(
            {
              name: c.name,
              email: c.email.toLowerCase(),
              phone: c.phone,
              specialization: c.specialization,
              status: c.status,
              avatar_initials: c.avatarInitials || getInitials(c.name) || 'CN',
              joined_date: c.joinedDate || todayISO(),
              target_conversions: c.targetConversions || 12,
              account_enabled: false,
            },
            { onConflict: 'email' }
          )
          .select('id')
          .single();
        if (data?.id) counsellorMap.set(c.id, data.id);
      }

      for (const l of legacy.leads) {
        const { data } = await supabase
          .from('leads')
          .insert({
            full_name: l.fullName,
            email: l.email || null,
            phone: l.phone,
            current_city: l.currentCity || null,
            interested_destination: l.interestedDestination,
            interested_visa_type: l.interestedVisaType,
            service_category: l.serviceCategory ?? 'Study Abroad',
            source: l.source || null,
            referral_name: l.referralName || null,
            partner_agency_name: l.partnerAgencyName || null,
            assigned_counsellor_id: l.assignedCounsellorId
              ? counsellorMap.get(l.assignedCounsellorId) ?? null
              : null,
            stage: l.stage,
            status: l.status,
            notes: l.notes ?? '',
            negotiation_notes: l.negotiationNotes ?? null,
            created_date: l.createdDate || todayISO(),
            last_contact_date: l.lastContactDate || null,
            next_follow_up_at: l.nextFollowUpAt || null,
            lost_reason: l.lostReason ?? null,
            lost_reason_notes: l.lostReasonNotes ?? null,
            lost_at: l.lostAt || null,
            converted_at: l.convertedAt || null,
            created_by: session.userId,
          })
          .select('id')
          .single();
        if (data?.id) leadMap.set(l.id, data.id);
      }

      for (const cust of legacy.customers) {
        const mappedLeadId = cust.sourceLeadId ? leadMap.get(cust.sourceLeadId) ?? null : null;
        const { data } = await supabase
          .from('clients')
          .insert({
            client_code: cust.customerCode,
            source_lead_id: mappedLeadId,
            full_name: cust.fullName,
            email: cust.email || null,
            phone: cust.phone,
            date_of_birth: cust.dateOfBirth || null,
            nationality: cust.nationality || null,
            passport_number: cust.passportNumber || null,
            current_city: cust.currentCity || null,
            interested_destination: cust.interestedDestination,
            visa_category: cust.visaCategory,
            service_category: cust.serviceCategory ?? 'Study Abroad',
            journey_step: cust.journeyStep ?? 'Counselling and Consultation',
            assigned_counsellor_id: cust.assignedCounsellorId
              ? counsellorMap.get(cust.assignedCounsellorId) ?? null
              : null,
            status: cust.status,
            joined_date: cust.joinedDate || todayISO(),
            notes: cust.notes ?? '',
            created_by: session.userId,
          })
          .select('id')
          .single();
        if (data?.id) {
          clientMap.set(cust.id, data.id);
          if (mappedLeadId) {
            await supabase
              .from('leads')
              .update({ converted_client_id: data.id })
              .eq('id', mappedLeadId);
          }
        }
      }

      for (const q of legacy.quotations) {
        const leadId = q.subjectType === 'Lead' ? leadMap.get(q.subjectId) ?? null : null;
        const clientId = q.subjectType === 'Customer' ? clientMap.get(q.subjectId) ?? null : null;
        if (!leadId && !clientId) continue;
        const { data } = await supabase
          .from('quotations')
          .insert({
            quotation_number: q.quotationNumber,
            subject_type: q.subjectType,
            lead_id: leadId,
            client_id: clientId,
            subject_name: q.subjectName,
            subject_email: q.subjectEmail ?? null,
            subject_phone: q.subjectPhone ?? null,
            destination_country: q.destinationCountry,
            visa_category: q.visaCategory,
            service_category: q.serviceCategory,
            service_description: q.serviceDescription,
            consultancy_fee: q.consultancyFee,
            additional_charges: q.additionalCharges,
            discount: q.discount,
            total_amount: q.totalAmount,
            created_date: q.createdDate,
            expiry_date: q.expiryDate,
            status: q.status,
            notes: q.notes ?? '',
            converted_at: q.convertedAt || null,
            created_by: session.userId,
          })
          .select('id')
          .single();
        if (data?.id) quotationMap.set(q.id, data.id);
      }

      for (const inv of legacy.invoices) {
        const mappedClient = clientMap.get(inv.customerId);
        if (!mappedClient) continue;
        const mappedQuote = inv.sourceQuotationId
          ? quotationMap.get(inv.sourceQuotationId) ?? null
          : null;
        const { data: invRow } = await supabase
          .from('invoices')
          .insert({
            invoice_number: inv.invoiceNumber,
            client_id: mappedClient,
            source_quotation_id: mappedQuote,
            service_category: inv.serviceCategory ?? null,
            service_description: inv.serviceDescription,
            invoice_date: inv.invoiceDate,
            due_date: inv.dueDate,
            total_amount: inv.totalAmount,
            amount_paid: inv.amountPaid,
            balance_due: inv.balanceDue,
            status: inv.status,
            notes: inv.notes ?? '',
            created_by: session.userId,
          })
          .select('id')
          .single();

        if (invRow?.id && inv.paymentHistory.length > 0) {
          for (const p of inv.paymentHistory) {
            await supabase.from('invoice_payments').insert({
              invoice_id: invRow.id,
              amount: p.amount,
              payment_date: p.paymentDate,
              method: p.method,
              reference: p.reference ?? null,
              notes: p.notes ?? null,
              recorded_by: session.userId,
            });
          }
        }
      }

      for (const apt of legacy.appointments) {
        const mappedClient = clientMap.get(apt.customerId);
        const mappedCounsellor = counsellorMap.get(apt.counsellorId);
        if (!mappedClient || !mappedCounsellor) continue;
        await supabase.from('appointments').insert({
          client_id: mappedClient,
          counsellor_id: mappedCounsellor,
          appointment_date: apt.date,
          appointment_time: apt.time,
          type: apt.type,
          location_or_link: apt.locationOrLink,
          status: apt.status,
          notes: apt.notes ?? '',
          created_by: session.userId,
        });
      }

      for (const fu of legacy.followUps) {
        const leadId = fu.subjectType === 'Lead' ? leadMap.get(fu.subjectId) ?? null : null;
        const clientId = fu.subjectType === 'Customer' ? clientMap.get(fu.subjectId) ?? null : null;
        if (!leadId && !clientId) continue;
        await supabase.from('follow_ups').insert({
          subject_type: fu.subjectType,
          lead_id: leadId,
          client_id: clientId,
          subject_name: fu.subjectName,
          assigned_counsellor_id: fu.assignedCounsellorId
            ? counsellorMap.get(fu.assignedCounsellorId) ?? null
            : null,
          follow_up_date: fu.followUpDate,
          follow_up_time: fu.followUpTime || null,
          type: fu.type,
          notes: fu.notes,
          status: fu.status,
          completed_at: fu.completedAt || null,
          created_by: session.userId,
        });
      }

      clearLegacyLocalCRMData();
      setHasLegacyLocalData(false);
      await refreshData();
      return {
        ok: true,
        summary: `Migrated ${legacy.counsellors.length} counsellors, ${legacy.leads.length} leads, ${legacy.customers.length} clients, ${legacy.quotations.length} quotations, and ${legacy.invoices.length} invoices into Supabase.`,
      };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to migrate local data.',
      };
    }
  };

  const dismissLegacyLocalData = () => {
    clearLegacyLocalCRMData();
    setHasLegacyLocalData(false);
  };

  useEffect(() => {
    const urlSet = createdObjectUrlsRef.current;
    return () => {
      for (const url of urlSet) {
        URL.revokeObjectURL(url);
      }
      urlSet.clear();
    };
  }, []);

  const resolveDocEntityName = (entityType: DocumentEntityType, entityId: string): string => {
    if (entityType === 'lead') {
      return leads.find((l) => l.id === entityId)?.fullName ?? 'Lead Record';
    }
    return customers.find((c) => c.id === entityId)?.fullName ?? 'Client Record';
  };

  const nowTimestampLabel = () => {
    const now = new Date();
    return `${now.toISOString().slice(0, 10)} ${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
  };

  const uploadDocuments: CRMContextValue['uploadDocuments'] = async (input) => {
    if (
      !canAccessDocumentEntity(
        input.entityType,
        input.entityId,
        leads,
        customers,
        session,
        permissions
      )
    ) {
      throw new Error('Permission denied: you cannot upload documents for this record.');
    }

    if (input.documentType === 'Other' && !input.customDocumentName?.trim()) {
      throw new Error('Custom document name is required when document type is Other.');
    }

    const { validFiles, errors } = validateSelectedFiles(input.files);
    if (validFiles.length === 0) {
      throw new Error(errors[0] ?? 'No valid files selected.');
    }

    const entityName = resolveDocEntityName(input.entityType, input.entityId);
    const todayStr = todayISO();
    const ts = nowTimestampLabel();
    const baseName =
      input.documentType === 'Other'
        ? input.customDocumentName!.trim()
        : input.documentType;

    const existingToReplace = input.replacesDocumentId
      ? documents.find((d) => d.id === input.replacesDocumentId)
      : undefined;

    const createdDocs: CRMDocument[] = [];
    const createdLogs: DocumentActivityEntry[] = [];

    validFiles.forEach((file, index) => {
      const scanStatus = simulateDemoScan(file.name);
      const objectUrl = URL.createObjectURL(file);
      createdObjectUrlsRef.current.add(objectUrl);

      const newId = `doc-local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${index}`;
      const docName =
        validFiles.length > 1 ? `${baseName} (${index + 1})` : baseName;
      const version = existingToReplace && index === 0 ? existingToReplace.version + 1 : 1;

      const nextDoc: CRMDocument = {
        id: newId,
        entityType: input.entityType,
        entityId: input.entityId,
        entityName,
        documentName: docName,
        documentType: input.documentType,
        customDocumentName: input.customDocumentName?.trim() || undefined,
        checklistItemId: input.checklistItemId ?? existingToReplace?.checklistItemId,
        isRequired: input.isRequired ?? existingToReplace?.isRequired,
        fileName: file.name,
        fileFormat: detectFileFormat(file.name, file.type),
        fileSizeBytes: file.size,
        mimeType: file.type || 'application/octet-stream',
        objectUrl,
        uploadDate: todayStr,
        uploadedBy: session.name || 'Workspace User',
        uploadedById: session.counsellorId || session.userId || 'local-user',
        requestedDate: existingToReplace?.requestedDate ?? todayStr,
        status: 'Received',
        issueDate: input.issueDate || undefined,
        expiryDate: input.expiryDate || undefined,
        scanStatus,
        version,
        replacesDocumentId:
          existingToReplace && index === 0 ? existingToReplace.id : undefined,
      };

      createdDocs.push(nextDoc);

      createdLogs.push({
        id: `dact-${newId}`,
        documentId: newId,
        entityType: input.entityType,
        entityId: input.entityId,
        documentName: docName,
        action: existingToReplace && index === 0 ? 'Replaced' : 'Uploaded',
        performedBy: session.name || 'Workspace User',
        performedByRole: session.role,
        timestamp: ts,
        details:
          existingToReplace && index === 0
            ? `Replaced "${existingToReplace.fileName}" (v${existingToReplace.version}) with "${file.name}" (${formatFileSize(file.size)}, ${scanStatus}).`
            : `Uploaded "${file.name}" (${detectFileFormat(file.name, file.type)}, ${formatFileSize(file.size)}, ${scanStatus}).`,
        previousValue: existingToReplace && index === 0 ? existingToReplace.status : undefined,
        newValue: 'Received',
      });
    });

    setDocuments((prev) => {
      const updatedPrev = existingToReplace
        ? prev.map((d) =>
            d.id === existingToReplace.id
              ? {
                  ...d,
                  isArchivedVersion: true,
                  replacedByDocumentId: createdDocs[0]?.id,
                }
              : d
          )
        : prev;
      return [...createdDocs, ...updatedPrev];
    });
    setDocumentActivityLogs((prev) => [...createdLogs, ...prev]);

    return { uploaded: createdDocs, errors };
  };

  const requestDocument: CRMContextValue['requestDocument'] = async (input) => {
    if (
      !canAccessDocumentEntity(
        input.entityType,
        input.entityId,
        leads,
        customers,
        session,
        permissions
      )
    ) {
      throw new Error('Permission denied: you cannot request documents for this record.');
    }

    const todayStr = todayISO();
    const id = `doc-req-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const entityName = resolveDocEntityName(input.entityType, input.entityId);

    const pendingDoc: CRMDocument = {
      id,
      entityType: input.entityType,
      entityId: input.entityId,
      entityName,
      documentName: input.documentName,
      documentType: input.documentType,
      checklistItemId: input.checklistItemId,
      isRequired: input.isRequired,
      fileName: 'Awaiting upload',
      fileFormat: '—',
      fileSizeBytes: 0,
      mimeType: '',
      uploadDate: '',
      uploadedBy: session.name || 'Workspace User',
      uploadedById: session.counsellorId || session.userId || 'local-user',
      requestedDate: todayStr,
      status: 'Pending',
      scanStatus: 'Awaiting Scan',
      version: 1,
    };

    const logEntry: DocumentActivityEntry = {
      id: `dact-${id}`,
      documentId: id,
      entityType: input.entityType,
      entityId: input.entityId,
      documentName: input.documentName,
      action: 'Requested',
      performedBy: session.name || 'Workspace User',
      performedByRole: session.role,
      timestamp: nowTimestampLabel(),
      details: `Requested ${input.documentName} from ${entityName}.`,
      newValue: 'Pending',
    };

    setDocuments((prev) => [pendingDoc, ...prev]);
    setDocumentActivityLogs((prev) => [logEntry, ...prev]);
    return pendingDoc;
  };

  const verifyDocument = async (documentId: string): Promise<void> => {
    if (!permissions.isAdmin) {
      throw new Error('Only Admin reviewers can verify documents.');
    }
    const target = documents.find((d) => d.id === documentId);
    if (!target) return;
    if (target.status === 'Pending') {
      throw new Error('Cannot verify a document before a file has been uploaded.');
    }

    const todayStr = todayISO();
    setDocuments((prev) =>
      prev.map((d) =>
        d.id === documentId
          ? {
              ...d,
              status: 'Verified',
              rejectionReason: undefined,
              verifiedBy: session.name || 'Admin',
              verifiedAt: todayStr,
            }
          : d
      )
    );
    setDocumentActivityLogs((prev) => [
      {
        id: `dact-ver-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        documentId,
        entityType: target.entityType,
        entityId: target.entityId,
        documentName: target.documentName,
        action: 'Verified',
        performedBy: session.name || 'Admin',
        performedByRole: session.role,
        timestamp: nowTimestampLabel(),
        details: `Verified "${target.fileName}" after admin review.`,
        previousValue: target.status,
        newValue: 'Verified',
      },
      ...prev,
    ]);
  };

  const rejectDocument = async (documentId: string, reason: string): Promise<void> => {
    if (!permissions.isAdmin) {
      throw new Error('Only Admin reviewers can reject documents.');
    }
    const cleanReason = reason.trim();
    if (cleanReason.length < 3) {
      throw new Error('Rejection reason is mandatory (minimum 3 characters).');
    }
    const target = documents.find((d) => d.id === documentId);
    if (!target) return;

    setDocuments((prev) =>
      prev.map((d) =>
        d.id === documentId
          ? {
              ...d,
              status: 'Rejected',
              rejectionReason: cleanReason,
            }
          : d
      )
    );
    setDocumentActivityLogs((prev) => [
      {
        id: `dact-rej-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        documentId,
        entityType: target.entityType,
        entityId: target.entityId,
        documentName: target.documentName,
        action: 'Rejected',
        performedBy: session.name || 'Admin',
        performedByRole: session.role,
        timestamp: nowTimestampLabel(),
        details: `Rejected "${target.fileName}". Reason: ${cleanReason}`,
        previousValue: target.status,
        newValue: 'Rejected',
      },
      ...prev,
    ]);
  };

  const updateDocumentExpiry = async (
    documentId: string,
    issueDate?: string,
    expiryDate?: string
  ): Promise<void> => {
    const target = documents.find((d) => d.id === documentId);
    if (!target) return;
    if (
      !canAccessDocumentEntity(
        target.entityType,
        target.entityId,
        leads,
        customers,
        session,
        permissions
      )
    ) {
      throw new Error('Permission denied: cannot update expiry for this document.');
    }

    setDocuments((prev) =>
      prev.map((d) =>
        d.id === documentId
          ? {
              ...d,
              issueDate: issueDate || undefined,
              expiryDate: expiryDate || undefined,
            }
          : d
      )
    );
    setDocumentActivityLogs((prev) => [
      {
        id: `dact-exp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        documentId,
        entityType: target.entityType,
        entityId: target.entityId,
        documentName: target.documentName,
        action: 'Expiry Updated',
        performedBy: session.name || 'Workspace User',
        performedByRole: session.role,
        timestamp: nowTimestampLabel(),
        details: expiryDate
          ? `Updated expiry date to ${expiryDate}${issueDate ? ` (Issue: ${issueDate})` : ''}.`
          : 'Cleared document expiry date.',
        previousValue: target.expiryDate ?? 'None',
        newValue: expiryDate ?? 'None',
      },
      ...prev,
    ]);
  };

  const recordDocumentDownload = async (documentId: string): Promise<void> => {
    const target = documents.find((d) => d.id === documentId);
    if (!target) return;
    if (
      !canAccessDocumentEntity(
        target.entityType,
        target.entityId,
        leads,
        customers,
        session,
        permissions
      )
    ) {
      throw new Error('Permission denied: you do not have access to download this document.');
    }
    if (target.status === 'Pending' || target.fileSizeBytes === 0) {
      throw new Error('No uploaded file is available to download yet.');
    }

    if (typeof window !== 'undefined') {
      const a = document.createElement('a');
      let tempUrl: string | null = null;
      if (target.objectUrl) {
        a.href = target.objectUrl;
      } else {
        const placeholderBlob = new Blob(
          [
            `Thani Immigrations CRM — Local Demo Document\n` +
              `Document Name: ${target.documentName}\n` +
              `Document Type: ${target.documentType}\n` +
              `Client/Lead: ${target.entityName}\n` +
              `Original File: ${target.fileName}\n` +
              `Status: ${target.status}\n` +
              `Scan Status: ${target.scanStatus}\n` +
              `Uploaded By: ${target.uploadedBy} on ${target.uploadDate}\n`,
          ],
          { type: 'text/plain;charset=utf-8' }
        );
        tempUrl = URL.createObjectURL(placeholderBlob);
        a.href = tempUrl;
      }
      a.download = target.fileName || `${target.documentName}.txt`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      if (tempUrl) {
        window.setTimeout(() => URL.revokeObjectURL(tempUrl!), 1000);
      }
    }

    const now = new Date();
    const downloadDate = now.toISOString().slice(0, 10);
    const downloadTime = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;

    const logRow: DocumentDownloadLog = {
      id: `ddown-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      documentId: target.id,
      documentName: target.documentName,
      entityType: target.entityType,
      entityId: target.entityId,
      clientName: target.entityName,
      downloadedBy: session.name || 'Workspace User',
      downloadedById: session.userId || session.counsellorId || 'local-user',
      userRole: session.role,
      downloadDate,
      downloadTime,
      timestamp: now.toISOString(),
    };

    setDocumentDownloadLogs((prev) => [logRow, ...prev]);
    setDocumentActivityLogs((prev) => [
      {
        id: `dact-dl-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        documentId: target.id,
        entityType: target.entityType,
        entityId: target.entityId,
        documentName: target.documentName,
        action: 'Downloaded',
        performedBy: session.name || 'Workspace User',
        performedByRole: session.role,
        timestamp: `${downloadDate} ${downloadTime}`,
        details: `Downloaded "${target.fileName}" (${session.role}).`,
      },
      ...prev,
    ]);
  };

  const updateChecklistTemplate = (
    serviceKey: DocumentChecklistServiceKey,
    items: DocumentChecklistTemplateItem[]
  ) => {
    if (!permissions.isAdmin) return;
    setChecklistTemplates((prev) => ({
      ...prev,
      [serviceKey]: items.map((item) => ({ ...item })),
    }));
  };

  const resetChecklistTemplates = () => {
    if (!permissions.isAdmin) return;
    setChecklistTemplates(cloneChecklistTemplates(DEFAULT_DOCUMENT_CHECKLIST_TEMPLATES));
  };

  return (
    <CRMContext.Provider
      value={{
        leads,
        customers,
        counsellors,
        quotations,
        invoices,
        appointments,
        followUps,
        activities,
        settings,
        isLoadingAuth,
        isLoadingData,
        dbError,
        clearDbError: () => setDbError(null),
        refreshData,
        getCounsellorName,
        addLead,
        updateLead,
        moveLeadStage,
        markLeadAsLost,
        reassignLeadWithReason,
        recordLeadFollowUpActivity,
        readNotificationIds,
        markNotificationRead,
        markAllNotificationsRead,
        deleteLead,
        findMatchingCustomerForLead,
        convertLeadToCustomer,
        addCustomer,
        updateCustomer,
        deleteCustomer,
        addCounsellor,
        updateCounsellor,
        deleteCounsellor,
        assignLeadToCounsellor,
        assignCustomerToCounsellor,
        deactivateCounsellorAccess,
        reactivateCounsellorAccess,
        reassignCounsellorCaseload,
        addQuotation,
        updateQuotation,
        deleteQuotation,
        convertQuotationToInvoice,
        addInvoice,
        updateInvoice,
        deleteInvoice,
        recordInvoicePayment,
        addAppointment,
        updateAppointment,
        cancelAppointment,
        deleteAppointment,
        addFollowUp,
        updateFollowUp,
        completeFollowUp,
        deleteFollowUp,
        updateSettings,
        resetSettings,
        theme,
        activeRole: session.role,
        session,
        permissions,
        globalModuleAvailability,
        employeePermissionsByCounsellor,
        updatePermissionsConfig,
        documentNumbering,
        updateDocumentNumbering,
        currentCounsellor,
        authNotice,
        clearAuthNotice: () => setAuthNotice(null),
        signInWithPassword,
        logout,
        setTheme,
        hasLegacyLocalData,
        importLegacyLocalData,
        dismissLegacyLocalData,
        documents,
        documentActivityLogs,
        documentDownloadLogs,
        checklistTemplates,
        uploadDocuments,
        requestDocument,
        verifyDocument,
        rejectDocument,
        updateDocumentExpiry,
        recordDocumentDownload,
        updateChecklistTemplate,
        resetChecklistTemplates,
      }}
    >
      {children}
    </CRMContext.Provider>
  );
}

export function useCRM() {
  const ctx = useContext(CRMContext);
  if (!ctx) {
    throw new Error('useCRM must be used within a CRMProvider');
  }
  return ctx;
}
