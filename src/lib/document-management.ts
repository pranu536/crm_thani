import type {
  AuthSession,
  CRMDocument,
  Counsellor,
  Customer,
  DocumentActivityEntry,
  DocumentChecklistServiceKey,
  DocumentChecklistTemplateItem,
  DocumentDownloadLog,
  DocumentScanStatus,
  DocumentTypeOption,
  Lead,
} from '@/types';
import type { RolePermissions } from '@/lib/rbac';

export const DEFAULT_MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
export const DEFAULT_MAX_FILE_SIZE_LABEL = '10 MB';

export const STANDARD_DOCUMENT_TYPES: readonly DocumentTypeOption[] = [
  'Passport',
  'Photo',
  'Education Certificates',
  'Experience Letters',
  'IELTS / PTE Score',
  'Bank Statements',
  'Offer Letter',
  'Visa Copy',
  'Agreement',
  'Payment Receipt',
  'Other',
];

export const ALL_CHECKLIST_DOCUMENT_TYPES: readonly DocumentTypeOption[] = [
  ...STANDARD_DOCUMENT_TYPES,
  'Travel Information',
  'Employment / Education Evidence',
];

export const DOCUMENT_SERVICE_KEYS: readonly DocumentChecklistServiceKey[] = [
  'Work Permit',
  'Visit Visa',
  'Permanent Residency (PR)',
];

export const DEFAULT_DOCUMENT_CHECKLIST_TEMPLATES: Record<
  DocumentChecklistServiceKey,
  DocumentChecklistTemplateItem[]
> = {
  'Work Permit': [
    { id: 'wp-passport', label: 'Passport', documentType: 'Passport', required: true },
    { id: 'wp-photo', label: 'Photo', documentType: 'Photo', required: true },
    {
      id: 'wp-edu',
      label: 'Education Certificates',
      documentType: 'Education Certificates',
      required: true,
    },
    {
      id: 'wp-exp',
      label: 'Experience Letters',
      documentType: 'Experience Letters',
      required: true,
    },
    {
      id: 'wp-ielts',
      label: 'IELTS / PTE Score (where applicable)',
      documentType: 'IELTS / PTE Score',
      required: false,
      note: 'Optional unless required by employer/country',
    },
    {
      id: 'wp-offer',
      label: 'Offer Letter',
      documentType: 'Offer Letter',
      required: true,
    },
    { id: 'wp-agreement', label: 'Agreement', documentType: 'Agreement', required: true },
    {
      id: 'wp-bank',
      label: 'Bank Statements (where applicable)',
      documentType: 'Bank Statements',
      required: false,
      note: 'Optional unless required for proof of funds',
    },
  ],
  'Visit Visa': [
    { id: 'vv-passport', label: 'Passport', documentType: 'Passport', required: true },
    { id: 'vv-photo', label: 'Photo', documentType: 'Photo', required: true },
    {
      id: 'vv-bank',
      label: 'Bank Statements',
      documentType: 'Bank Statements',
      required: true,
    },
    {
      id: 'vv-travel',
      label: 'Travel Information',
      documentType: 'Travel Information',
      required: true,
    },
    {
      id: 'vv-evidence',
      label: 'Employment / Education Evidence (where applicable)',
      documentType: 'Employment / Education Evidence',
      required: false,
      note: 'Optional depending on applicant profile',
    },
  ],
  'Permanent Residency (PR)': [
    { id: 'pr-passport', label: 'Passport', documentType: 'Passport', required: true },
    { id: 'pr-photo', label: 'Photo', documentType: 'Photo', required: true },
    {
      id: 'pr-edu',
      label: 'Education Certificates',
      documentType: 'Education Certificates',
      required: true,
    },
    {
      id: 'pr-exp',
      label: 'Experience Letters',
      documentType: 'Experience Letters',
      required: true,
    },
    {
      id: 'pr-ielts',
      label: 'IELTS / PTE Score',
      documentType: 'IELTS / PTE Score',
      required: true,
    },
    {
      id: 'pr-bank',
      label: 'Bank Statements (where applicable)',
      documentType: 'Bank Statements',
      required: false,
      note: 'Optional where exemptions apply',
    },
    {
      id: 'pr-other',
      label: 'Other supporting documents',
      documentType: 'Other',
      required: false,
      note: 'Optional supporting documents',
    },
  ],
};

export function cloneChecklistTemplates(
  src: Record<DocumentChecklistServiceKey, DocumentChecklistTemplateItem[]> = DEFAULT_DOCUMENT_CHECKLIST_TEMPLATES
): Record<DocumentChecklistServiceKey, DocumentChecklistTemplateItem[]> {
  return {
    'Work Permit': src['Work Permit'].map((item) => ({ ...item })),
    'Visit Visa': src['Visit Visa'].map((item) => ({ ...item })),
    'Permanent Residency (PR)': src['Permanent Residency (PR)'].map((item) => ({ ...item })),
  };
}

export function mapServiceToChecklistKey(
  visaCategory?: string,
  serviceCategory?: string
): DocumentChecklistServiceKey {
  const combined = `${serviceCategory ?? ''} ${visaCategory ?? ''}`.toLowerCase();
  if (
    combined.includes('work') ||
    combined.includes('job') ||
    combined.includes('skilled')
  ) {
    return 'Work Permit';
  }
  if (
    combined.includes('visit') ||
    combined.includes('tourist') ||
    combined.includes('schengen') ||
    combined.includes('tour')
  ) {
    return 'Visit Visa';
  }
  return 'Permanent Residency (PR)';
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round((bytes / 1024) * 10) / 10} KB`;
  return `${Math.round((bytes / (1024 * 1024)) * 100) / 100} MB`;
}

export function detectFileFormat(fileName: string, mimeType = ''): string {
  const ext = fileName.split('.').pop()?.trim().toLowerCase() ?? '';
  if (ext === 'pdf' || mimeType === 'application/pdf') return 'PDF';
  if (ext === 'jpg') return 'JPG';
  if (ext === 'jpeg' || mimeType === 'image/jpeg') return 'JPEG';
  if (ext === 'png' || mimeType === 'image/png') return 'PNG';
  return ext ? ext.toUpperCase() : 'UNKNOWN';
}

export interface FileValidationResult {
  validFiles: File[];
  errors: string[];
}

export function validateSelectedFiles(
  files: File[],
  maxBytes = DEFAULT_MAX_FILE_SIZE_BYTES
): FileValidationResult {
  if (!files || files.length === 0) {
    return { validFiles: [], errors: ['Please select at least one PDF, JPG, JPEG, or PNG file.'] };
  }

  const errors: string[] = [];
  const validFiles: File[] = [];
  const seenKeys = new Set<string>();
  const allowedExts = new Set(['pdf', 'jpg', 'jpeg', 'png']);
  const allowedMimes = new Set(['application/pdf', 'image/jpeg', 'image/jpg', 'image/png']);
  const invalidNameRe = /[<>:"/\\|?*\x00-\x1f]/;

  for (const file of files) {
    const trimmedName = file.name.trim();
    if (!trimmedName || trimmedName.length > 180 || invalidNameRe.test(trimmedName)) {
      errors.push(`"${file.name}": Invalid file name.`);
      continue;
    }

    const dedupeKey = `${trimmedName.toLowerCase()}::${file.size}`;
    if (seenKeys.has(dedupeKey)) {
      errors.push(`"${trimmedName}": Duplicate file selected in the same upload batch.`);
      continue;
    }
    seenKeys.add(dedupeKey);

    const ext = trimmedName.split('.').pop()?.toLowerCase() ?? '';
    const mimeOk = file.type ? allowedMimes.has(file.type.toLowerCase()) : true;
    if (!allowedExts.has(ext) || !mimeOk) {
      errors.push(`"${trimmedName}": Unsupported format. Allowed formats are PDF, JPG, JPEG, and PNG.`);
      continue;
    }

    if (file.size <= 0) {
      errors.push(`"${trimmedName}": File appears to be empty (0 bytes).`);
      continue;
    }

    if (file.size > maxBytes) {
      errors.push(
        `"${trimmedName}": Exceeds the ${DEFAULT_MAX_FILE_SIZE_LABEL} maximum file size limit (${formatFileSize(file.size)}).`
      );
      continue;
    }

    validFiles.push(file);
  }

  return { validFiles, errors };
}

export function simulateDemoScan(fileName: string): DocumentScanStatus {
  const lower = fileName.toLowerCase();
  if (lower.includes('eicar') || lower.includes('virus') || lower.includes('malware') || lower.includes('infected')) {
    return 'Scan Failed';
  }
  return 'Demo Scan Passed';
}

export interface ChecklistItemEvaluation {
  template: DocumentChecklistTemplateItem;
  status: 'Verified' | 'Received' | 'Pending' | 'Rejected';
  matchedDocument?: CRMDocument;
  rejectionReason?: string;
}

export interface DocumentChecklistSummary {
  serviceKey: DocumentChecklistServiceKey;
  items: ChecklistItemEvaluation[];
  totalRequired: number;
  verifiedRequired: number;
  receivedCount: number;
  pendingRequiredCount: number;
  rejectedRequiredCount: number;
  completionPercentage: number;
}

export function computeChecklistSummary(
  entityType: 'lead' | 'customer',
  entityId: string,
  serviceKey: DocumentChecklistServiceKey,
  templates: Record<DocumentChecklistServiceKey, DocumentChecklistTemplateItem[]>,
  allDocuments: CRMDocument[]
): DocumentChecklistSummary {
  const entityDocs = allDocuments.filter(
    (d) =>
      !d.isArchivedVersion &&
      d.entityType === entityType &&
      d.entityId === entityId
  );

  const templateItems = templates[serviceKey] ?? DEFAULT_DOCUMENT_CHECKLIST_TEMPLATES[serviceKey];
  const items: ChecklistItemEvaluation[] = templateItems.map((tpl) => {
    const matched = entityDocs
      .filter(
        (d) =>
          d.checklistItemId === tpl.id ||
          (d.documentType === tpl.documentType && tpl.documentType !== 'Other')
      )
      .sort((a, b) => b.version - a.version || b.uploadDate.localeCompare(a.uploadDate))[0];

    const status = matched?.status ?? 'Pending';
    return {
      template: tpl,
      status,
      matchedDocument: matched,
      rejectionReason: matched?.status === 'Rejected' ? matched.rejectionReason : undefined,
    };
  });

  const requiredItems = items.filter((i) => i.template.required);
  const totalRequired = requiredItems.length;
  const verifiedRequired = requiredItems.filter((i) => i.status === 'Verified').length;
  const receivedCount = items.filter((i) => i.status === 'Received').length;
  const pendingRequiredCount = requiredItems.filter((i) => i.status === 'Pending').length;
  const rejectedRequiredCount = requiredItems.filter((i) => i.status === 'Rejected').length;

  const completionPercentage =
    totalRequired > 0 ? Math.round((verifiedRequired / totalRequired) * 100) : 0;

  return {
    serviceKey,
    items,
    totalRequired,
    verifiedRequired,
    receivedCount,
    pendingRequiredCount,
    rejectedRequiredCount,
    completionPercentage,
  };
}

export type ExpiryCategory = 'Expired' | '7d' | '30d' | '60d' | '90d' | null;

export interface ExpiryReminderInfo {
  document: CRMDocument;
  category: Exclude<ExpiryCategory, null>;
  daysRemaining: number;
  label: string;
  tone: 'red' | 'orange' | 'amber';
}

export function evaluateDocumentExpiry(
  doc: CRMDocument,
  now: Date
): ExpiryReminderInfo | null {
  if (doc.isArchivedVersion || !doc.expiryDate) return null;
  const todayStr = now.toISOString().slice(0, 10);
  const todayMs = new Date(`${todayStr}T00:00:00Z`).getTime();
  const expMs = new Date(`${doc.expiryDate}T00:00:00Z`).getTime();
  if (Number.isNaN(expMs)) return null;

  const daysRemaining = Math.round((expMs - todayMs) / (1000 * 60 * 60 * 24));

  if (daysRemaining < 0) {
    return {
      document: doc,
      category: 'Expired',
      daysRemaining,
      label: `Expired ${Math.abs(daysRemaining)} day${Math.abs(daysRemaining) === 1 ? '' : 's'} ago`,
      tone: 'red',
    };
  }
  if (daysRemaining <= 7) {
    return {
      document: doc,
      category: '7d',
      daysRemaining,
      label: daysRemaining === 0 ? 'Expires today' : `Expiring in ${daysRemaining}d (7-day alert)`,
      tone: 'red',
    };
  }
  if (daysRemaining <= 30) {
    return {
      document: doc,
      category: '30d',
      daysRemaining,
      label: `Expiring in ${daysRemaining} days (30-day alert)`,
      tone: 'orange',
    };
  }
  if (daysRemaining <= 60) {
    return {
      document: doc,
      category: '60d',
      daysRemaining,
      label: `Expiring in ${daysRemaining} days (60-day alert)`,
      tone: 'orange',
    };
  }
  if (daysRemaining <= 90) {
    return {
      document: doc,
      category: '90d',
      daysRemaining,
      label: `Expiring in ${daysRemaining} days (90-day alert)`,
      tone: 'amber',
    };
  }
  return null;
}

export interface PendingDocumentClientRow {
  customer: Customer;
  clientId: string;
  clientName: string;
  phone: string;
  serviceType: DocumentChecklistServiceKey;
  pendingDocuments: string[];
  rejectedDocuments: Array<{ name: string; reason?: string }>;
  daysPending: number;
  assignedCounsellorId: string;
  assignedEmployee: string;
  completionPercentage: number;
  lastDocumentUpdate: string;
}

export function computePendingDocumentsReport(
  customers: Customer[],
  templates: Record<DocumentChecklistServiceKey, DocumentChecklistTemplateItem[]>,
  allDocuments: CRMDocument[],
  getCounsellorName: (id: string) => string,
  now: Date
): PendingDocumentClientRow[] {
  const todayMs = new Date(`${now.toISOString().slice(0, 10)}T00:00:00Z`).getTime();
  const rows: PendingDocumentClientRow[] = [];

  for (const customer of customers) {
    if (customer.status === 'Inactive' || customer.status === 'Completed') continue;

    const serviceType = mapServiceToChecklistKey(
      customer.visaCategory,
      customer.serviceCategory
    );
    const summary = computeChecklistSummary(
      'customer',
      customer.id,
      serviceType,
      templates,
      allDocuments
    );

    const requiredPending = summary.items.filter(
      (i) => i.template.required && i.status === 'Pending'
    );
    const requiredRejected = summary.items.filter(
      (i) => i.template.required && i.status === 'Rejected'
    );

    if (requiredPending.length === 0 && requiredRejected.length === 0) continue;

    const customerDocs = allDocuments.filter(
      (d) => !d.isArchivedVersion && d.entityType === 'customer' && d.entityId === customer.id
    );

    const requestCandidates = [...requiredPending, ...requiredRejected]
      .map((i) => i.matchedDocument?.requestedDate || customer.joinedDate)
      .filter(Boolean);

    const oldestReqDate =
      requestCandidates.sort()[0] || customer.joinedDate || now.toISOString().slice(0, 10);
    const reqMs = new Date(`${oldestReqDate}T00:00:00Z`).getTime();
    const daysPending = Number.isNaN(reqMs)
      ? 0
      : Math.max(0, Math.floor((todayMs - reqMs) / (1000 * 60 * 60 * 24)));

    const lastDocDates = customerDocs
      .map((d) => d.verifiedAt || d.uploadDate || d.requestedDate || '')
      .filter(Boolean)
      .sort()
      .reverse();

    rows.push({
      customer,
      clientId: customer.id,
      clientName: customer.fullName,
      phone: customer.phone,
      serviceType,
      pendingDocuments: requiredPending.map((i) => i.template.label),
      rejectedDocuments: requiredRejected.map((i) => ({
        name: i.template.label,
        reason: i.rejectionReason,
      })),
      daysPending,
      assignedCounsellorId: customer.assignedCounsellorId,
      assignedEmployee: getCounsellorName(customer.assignedCounsellorId),
      completionPercentage: summary.completionPercentage,
      lastDocumentUpdate: lastDocDates[0] || customer.joinedDate || '—',
    });
  }

  return rows.sort((a, b) => b.daysPending - a.daysPending);
}

export function canAccessDocumentEntity(
  entityType: 'lead' | 'customer',
  entityId: string,
  leads: Lead[],
  customers: Customer[],
  session: AuthSession,
  permissions: RolePermissions
): boolean {
  if (!session.authenticated) return false;
  if (permissions.isAdmin) return true;

  const selfId = session.counsellorId;
  if (!selfId) return false;

  if (entityType === 'lead') {
    if (permissions.canManageAllLeads) return true;
    const lead = leads.find((l) => l.id === entityId);
    return Boolean(lead && lead.assignedCounsellorId === selfId);
  }

  const cust = customers.find((c) => c.id === entityId);
  return Boolean(cust && cust.assignedCounsellorId === selfId);
}

function addOffsetDaysISO(now: Date, offsetDays: number): string {
  const dt = new Date(now);
  dt.setDate(dt.getDate() + offsetDays);
  return dt.toISOString().slice(0, 10);
}

export function buildDemoDocumentsForCRM(
  customers: Customer[],
  leads: Lead[],
  counsellors: Counsellor[],
  now: Date
): {
  documents: CRMDocument[];
  activityLogs: DocumentActivityEntry[];
  downloadLogs: DocumentDownloadLog[];
} {
  const documents: CRMDocument[] = [];
  const activityLogs: DocumentActivityEntry[] = [];
  const downloadLogs: DocumentDownloadLog[] = [];

  const getEmpName = (id?: string) =>
    counsellors.find((c) => c.id === id)?.name ?? 'Thani Admin';

  const firstCust = customers[0];
  const secondCust = customers[1];
  const firstLead = leads.find((l) => l.stage !== 'Converted' && l.stage !== 'Lost') ?? leads[0];

  if (firstCust) {
    const empName = getEmpName(firstCust.assignedCounsellorId);
    const empId = firstCust.assignedCounsellorId || 'demo-emp';
    const d1: CRMDocument = {
      id: `doc-demo-${firstCust.id}-1`,
      entityType: 'customer',
      entityId: firstCust.id,
      entityName: firstCust.fullName,
      documentName: 'Passport Copy',
      documentType: 'Passport',
      checklistItemId: 'pr-passport',
      isRequired: true,
      fileName: `${firstCust.fullName.toLowerCase().replace(/\s+/g, '_')}_passport.pdf`,
      fileFormat: 'PDF',
      fileSizeBytes: 1840 * 1024,
      mimeType: 'application/pdf',
      isMockDemoFile: true,
      uploadDate: addOffsetDaysISO(now, -14),
      uploadedBy: empName,
      uploadedById: empId,
      requestedDate: addOffsetDaysISO(now, -20),
      status: 'Verified',
      verifiedBy: 'Admin Reviewer',
      verifiedAt: addOffsetDaysISO(now, -12),
      issueDate: addOffsetDaysISO(now, -1800),
      expiryDate: addOffsetDaysISO(now, 25), // 30-day alert
      scanStatus: 'Demo Scan Passed',
      version: 1,
    };

    const d2: CRMDocument = {
      id: `doc-demo-${firstCust.id}-2`,
      entityType: 'customer',
      entityId: firstCust.id,
      entityName: firstCust.fullName,
      documentName: 'IELTS Score Report',
      documentType: 'IELTS / PTE Score',
      checklistItemId: 'pr-ielts',
      isRequired: true,
      fileName: 'ielts_trf_scan.pdf',
      fileFormat: 'PDF',
      fileSizeBytes: 920 * 1024,
      mimeType: 'application/pdf',
      isMockDemoFile: true,
      uploadDate: addOffsetDaysISO(now, -5),
      uploadedBy: empName,
      uploadedById: empId,
      requestedDate: addOffsetDaysISO(now, -18),
      status: 'Rejected',
      rejectionReason: 'Uploaded scan is blurry and overall band score section is cropped.',
      issueDate: addOffsetDaysISO(now, -725),
      expiryDate: addOffsetDaysISO(now, 5), // 7-day alert
      scanStatus: 'Demo Scan Passed',
      version: 1,
    };

    const d3: CRMDocument = {
      id: `doc-demo-${firstCust.id}-3`,
      entityType: 'customer',
      entityId: firstCust.id,
      entityName: firstCust.fullName,
      documentName: 'Applicant Photo',
      documentType: 'Photo',
      checklistItemId: 'pr-photo',
      isRequired: true,
      fileName: 'applicant_photo.jpg',
      fileFormat: 'JPG',
      fileSizeBytes: 420 * 1024,
      mimeType: 'image/jpeg',
      isMockDemoFile: true,
      uploadDate: addOffsetDaysISO(now, -2),
      uploadedBy: empName,
      uploadedById: empId,
      requestedDate: addOffsetDaysISO(now, -18),
      status: 'Received',
      scanStatus: 'Demo Scan Passed',
      version: 1,
    };

    documents.push(d1, d2, d3);
    activityLogs.push(
      {
        id: `dact-${d1.id}-1`,
        documentId: d1.id,
        entityType: 'customer',
        entityId: firstCust.id,
        documentName: d1.documentName,
        action: 'Verified',
        performedBy: 'Admin Reviewer',
        performedByRole: 'Admin',
        timestamp: `${d1.verifiedAt} 11:20`,
        details: 'Passport verified against application details.',
        previousValue: 'Received',
        newValue: 'Verified',
      },
      {
        id: `dact-${d2.id}-1`,
        documentId: d2.id,
        entityType: 'customer',
        entityId: firstCust.id,
        documentName: d2.documentName,
        action: 'Rejected',
        performedBy: 'Admin Reviewer',
        performedByRole: 'Admin',
        timestamp: `${addOffsetDaysISO(now, -4)} 15:10`,
        details: `Rejected: ${d2.rejectionReason}`,
        previousValue: 'Received',
        newValue: 'Rejected',
      }
    );
    downloadLogs.push({
      id: `ddown-${d1.id}-1`,
      documentId: d1.id,
      documentName: d1.documentName,
      entityType: 'customer',
      entityId: firstCust.id,
      clientName: firstCust.fullName,
      downloadedBy: 'Admin Reviewer',
      downloadedById: 'demo-admin',
      userRole: 'Admin',
      downloadDate: addOffsetDaysISO(now, -1),
      downloadTime: '14:35:00',
      timestamp: `${addOffsetDaysISO(now, -1)}T14:35:00`,
    });
  }

  if (secondCust) {
    const empName = getEmpName(secondCust.assignedCounsellorId);
    const empId = secondCust.assignedCounsellorId || 'demo-emp';
    const d4: CRMDocument = {
      id: `doc-demo-${secondCust.id}-1`,
      entityType: 'customer',
      entityId: secondCust.id,
      entityName: secondCust.fullName,
      documentName: 'Previous Visa Copy',
      documentType: 'Visa Copy',
      isRequired: false,
      fileName: 'previous_visa.png',
      fileFormat: 'PNG',
      fileSizeBytes: 680 * 1024,
      mimeType: 'image/png',
      isMockDemoFile: true,
      uploadDate: addOffsetDaysISO(now, -10),
      uploadedBy: empName,
      uploadedById: empId,
      requestedDate: addOffsetDaysISO(now, -15),
      status: 'Verified',
      verifiedBy: 'Admin Reviewer',
      verifiedAt: addOffsetDaysISO(now, -9),
      issueDate: addOffsetDaysISO(now, -400),
      expiryDate: addOffsetDaysISO(now, -4), // Expired sample
      scanStatus: 'Demo Scan Passed',
      version: 1,
    };
    const d5: CRMDocument = {
      id: `doc-demo-${secondCust.id}-2`,
      entityType: 'customer',
      entityId: secondCust.id,
      entityName: secondCust.fullName,
      documentName: 'Bank Statements (Requested)',
      documentType: 'Bank Statements',
      checklistItemId: 'vv-bank',
      isRequired: true,
      fileName: 'Pending upload',
      fileFormat: '—',
      fileSizeBytes: 0,
      mimeType: '',
      uploadDate: '',
      uploadedBy: empName,
      uploadedById: empId,
      requestedDate: addOffsetDaysISO(now, -12),
      status: 'Pending',
      scanStatus: 'Awaiting Scan',
      version: 1,
    };
    documents.push(d4, d5);
    activityLogs.push({
      id: `dact-${d5.id}-1`,
      documentId: d5.id,
      entityType: 'customer',
      entityId: secondCust.id,
      documentName: d5.documentName,
      action: 'Requested',
      performedBy: empName,
      performedByRole: 'Employee',
      timestamp: `${d5.requestedDate} 10:00`,
      details: 'Requested required bank statements for visa processing.',
      newValue: 'Pending',
    });
  }

  if (firstLead) {
    const empName = getEmpName(firstLead.assignedCounsellorId);
    const empId = firstLead.assignedCounsellorId || 'demo-emp';
    const dl1: CRMDocument = {
      id: `doc-demo-${firstLead.id}-1`,
      entityType: 'lead',
      entityId: firstLead.id,
      entityName: firstLead.fullName,
      documentName: 'Passport',
      documentType: 'Passport',
      checklistItemId: 'pr-passport',
      isRequired: true,
      fileName: `${firstLead.fullName.toLowerCase().replace(/\s+/g, '_')}_passport.pdf`,
      fileFormat: 'PDF',
      fileSizeBytes: 1250 * 1024,
      mimeType: 'application/pdf',
      isMockDemoFile: true,
      uploadDate: addOffsetDaysISO(now, -3),
      uploadedBy: empName,
      uploadedById: empId,
      requestedDate: addOffsetDaysISO(now, -6),
      status: 'Received',
      issueDate: addOffsetDaysISO(now, -1500),
      expiryDate: addOffsetDaysISO(now, 52), // 60-day alert
      scanStatus: 'Demo Scan Passed',
      version: 1,
    };
    documents.push(dl1);
    activityLogs.push({
      id: `dact-${dl1.id}-1`,
      documentId: dl1.id,
      entityType: 'lead',
      entityId: firstLead.id,
      documentName: dl1.documentName,
      action: 'Uploaded',
      performedBy: empName,
      performedByRole: 'Employee',
      timestamp: `${dl1.uploadDate} 16:40`,
      details: 'Uploaded Passport PDF during initial assessment (Demo Scan Passed).',
      newValue: 'Received',
    });
  }

  return { documents, activityLogs, downloadLogs };
}
