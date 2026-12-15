export type LeadStage = 'New' | 'Negotiation' | 'Follow-up' | 'Won' | 'Lost';

export type LostReason =
  | 'Budget Issues'
  | 'Not Interested'
  | 'Competitor Selected'
  | 'Visa Eligibility Issues'
  | 'Documentation Issues'
  | 'No Response'
  | 'Changed Plans'
  | 'Other';

export type LeadStatus =
  | 'New'
  | 'Contacted'
  | 'Qualified'
  | 'Converted'
  | 'Not Interested'
  | 'Unreachable'
  | 'Lost';

export type LeadSource =
  | 'Website'
  | 'Referral'
  | 'Partner Agency'
  | 'Instagram'
  | 'Facebook'
  | 'YouTube'
  | 'Google'
  | 'Walk-in';

export type CustomerStatus = 'Active' | 'On Hold' | 'Completed' | 'Inactive';

export type CounsellorStatus = 'Active' | 'On Leave' | 'Inactive';

export type AppointmentType =
  | 'Initial Consultation'
  | 'Follow-up Consultation'
  | 'Document Verification'
  | 'Application Review';

export type AppointmentStatus =
  | 'Scheduled'
  | 'Completed'
  | 'Cancelled'
  | 'Rescheduled';

export type FollowUpStatus = 'Pending' | 'Completed' | 'Overdue';

export type FollowUpType =
  | 'Phone Call'
  | 'WhatsApp'
  | 'Email'
  | 'Meeting'
  | 'Video Meeting'
  | 'In-Person'
  | 'Other';

export type ImmigrationServiceCategory =
  | 'Permanent Residency'
  | 'Study Abroad'
  | 'Work Permits'
  | 'Job Seeker Visas'
  | 'Visit Visas'
  | 'Schengen Visas'
  | 'Investor and Business Visas'
  | 'Resume Marketing'
  | 'Coaching and Training'
  | 'Tours and Ticketing'
  | 'Language Coaching';

export interface ServiceCategoryConfig {
  id: string;
  name: string;
  description: string;
  subcategories: string[];
  enabled: boolean;
}

export interface ServiceSpecificDetails {
  // Study Abroad & Coaching
  preferredUniversity?: string;
  intendedCourse?: string;
  intakeTerm?: string;
  languageTest?: string;
  testScore?: string;
  trainingMode?: string;
  // PR, Work Permits & Job Seeker
  occupation?: string;
  skillAssessmentStatus?: string;
  jobOfferStatus?: string;
  // Visit, Schengen & Tours
  travelPurpose?: string;
  travelDate?: string;
  stayDuration?: string;
  travellersCount?: string;
  // Investor & Business
  businessProfile?: string;
  investmentCapital?: string;
  // Resume Marketing
  targetResumeCountry?: string;
  linkedinUrl?: string;
}

export interface ImmigrationJourneyStep {
  id: string;
  order: number;
  title: string;
  description: string;
  enabled: boolean;
}

export type QuotationStatus = 'Draft' | 'Sent' | 'Accepted' | 'Rejected' | 'Expired';

export type InvoiceStatus = 'Paid' | 'Partially Paid' | 'Pending' | 'Overdue';

export type PaymentMethod =
  | 'Bank Transfer'
  | 'Credit Card'
  | 'Wire Transfer'
  | 'Online Portal'
  | 'Cheque';

export interface AssignmentHistoryEntry {
  id: string;
  previousCounsellorId: string;
  previousCounsellorName: string;
  newCounsellorId: string;
  newCounsellorName: string;
  assignedBy: string;
  timestamp: string;
  note?: string;
}

export interface ActivityItem {
  id: string;
  entityType: 'lead' | 'customer' | 'quotation' | 'invoice' | 'appointment';
  entityId: string;
  title: string;
  description: string;
  actor: string;
  timestamp: string;
}

export interface Lead {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  currentCity: string;
  age?: number;
  experienceLevel?: string;
  highestQualification?: string;
  interestedDestination: string;
  interestedVisaType: string;
  serviceCategory?: ImmigrationServiceCategory;
  serviceSubcategory?: string;
  serviceDetails?: ServiceSpecificDetails;
  source?: LeadSource;
  referralName?: string;
  partnerAgencyName?: string;
  assignedCounsellorId: string;
  stage: LeadStage;
  status: LeadStatus;
  notes: string;
  negotiationNotes?: string;
  createdDate: string;
  updatedAt: string;
  lastContactDate?: string;
  nextFollowUpAt?: string;
  lostReason?: LostReason;
  lostReasonNotes?: string;
  lostAt?: string;
  convertedCustomerId?: string;
  convertedAt?: string;
  assignmentHistory?: AssignmentHistoryEntry[];
}

export interface Customer {
  id: string;
  customerCode: string;
  sourceLeadId?: string;
  fullName: string;
  email: string;
  phone: string;
  dateOfBirth: string;
  age?: number;
  experienceLevel?: string;
  highestQualification?: string;
  nationality: string;
  passportNumber: string;
  currentCity: string;
  interestedDestination: string;
  visaCategory: string;
  serviceCategory?: ImmigrationServiceCategory;
  serviceSubcategory?: string;
  serviceDetails?: ServiceSpecificDetails;
  journeyStep?: string;
  assignedCounsellorId: string;
  status: CustomerStatus;
  joinedDate: string;
  notes: string;
  assignmentHistory?: AssignmentHistoryEntry[];
}

export interface CounsellorLoginAccount {
  accountId: string;
  loginEmail: string;
  /**
   * Frontend prototype only: local credential for testing individual counsellor logins.
   * Replace with server-side authentication before deploying to production.
   */
  password: string;
  enabled: boolean;
  createdAt: string;
  lastLoginAt?: string;
  deactivatedAt?: string;
}

export interface Counsellor {
  id: string;
  name: string;
  email: string;
  phone: string;
  specialization: string;
  status: CounsellorStatus;
  avatarInitials: string;
  joinedDate: string;
  targetConversions: number;
  account?: CounsellorLoginAccount;
  permissions?: EmployeePermissionMap;
}

export interface Appointment {
  id: string;
  customerId: string;
  customerName: string;
  counsellorId: string;
  counsellorName: string;
  date: string;
  time: string;
  type: AppointmentType;
  locationOrLink: string;
  status: AppointmentStatus;
  notes: string;
}

export interface FollowUp {
  id: string;
  subjectType: 'Lead' | 'Customer';
  subjectId: string;
  leadId?: string;
  subjectName: string;
  assignedCounsellorId: string;
  assignedCounsellorName: string;
  followUpDate: string;
  followUpTime?: string;
  type: FollowUpType;
  notes: string;
  status: FollowUpStatus;
  completedAt?: string;
}

export interface Quotation {
  id: string;
  quotationNumber: string;
  subjectType: 'Lead' | 'Customer';
  subjectId: string;
  subjectName: string;
  subjectEmail?: string;
  subjectPhone?: string;
  destinationCountry: string;
  visaCategory: string;
  serviceCategory: ImmigrationServiceCategory;
  serviceDescription: string;
  consultancyFee: number;
  additionalCharges: number;
  discount: number;
  totalAmount: number;
  createdDate: string;
  expiryDate: string;
  status: QuotationStatus;
  notes: string;
  convertedInvoiceId?: string;
  convertedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface InvoicePaymentRecord {
  id: string;
  amount: number;
  paymentDate: string;
  method: PaymentMethod;
  reference?: string;
  notes?: string;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  sourceQuotationId?: string;
  sourceQuotationNumber?: string;
  serviceCategory?: ImmigrationServiceCategory;
  serviceDescription: string;
  invoiceDate: string;
  dueDate: string;
  totalAmount: number;
  amountPaid: number;
  balanceDue: number;
  status: InvoiceStatus;
  notes: string;
  paymentHistory: InvoicePaymentRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface LeadsOverTimePoint {
  month: string;
  leads: number;
  converted: number;
}

export interface MonthlyRevenuePoint {
  month: string;
  revenue: number;
  target: number;
}

export interface StatusDistributionPoint {
  status: string;
  count: number;
  color: string;
}

export interface CounsellorPerformancePoint {
  name: string;
  leads: number;
  customers: number;
  conversions: number;
}

export interface DashboardAnalytics {
  leadsOverTime: LeadsOverTimePoint[];
  monthlyRevenue: MonthlyRevenuePoint[];
}

export interface AppSettings {
  general: {
    workspaceName: string;
    timezone: string;
    currency: string;
    dateFormat: string;
    demoBannerVisible: boolean;
  };
  company: {
    companyName: string;
    registrationNumber: string;
    supportEmail: string;
    phone: string;
    address: string;
  };
  notifications: {
    newLeadAlert: boolean;
    appointmentReminders: boolean;
    overdueFollowUpDigest: boolean;
    quotationExpiryAlerts: boolean;
    invoiceReceipts: boolean;
  };
  display: {
    compactTables: boolean;
    showBreadcrumbs: boolean;
    defaultPageSize: number;
    sidebarDefaultCollapsed: boolean;
  };
  application: {
    autoAssignCounsellor: boolean;
    requirePassportMasking: boolean;
    defaultVisaDestinations: string[];
    defaultServiceCategory: ImmigrationServiceCategory;
    quotationValidityDays: number;
    invoiceDueDays: number;
  };
  appearance: {
    activeRole: WorkspaceRole;
    roleThemes: Record<WorkspaceRole, ThemeMode>;
    userThemes?: Record<string, ThemeMode>;
  };
  security?: {
    adminLoginEmail: string;
    adminPassword: string;
  };
  serviceCatalog?: ServiceCategoryConfig[];
  immigrationJourney: ImmigrationJourneyStep[];
}

export type ThemeMode = 'light' | 'dark';
export type WorkspaceRole = 'Admin' | 'Employee';

export type PermissionAction = 'view' | 'create' | 'edit' | 'delete';

export type CrmModuleKey =
  | 'dashboard'
  | 'leads'
  | 'clients'
  | 'employees'
  | 'appointments'
  | 'quotations'
  | 'invoices'
  | 'reports'
  | 'settings'
  | (string & {});

export interface ModuleActionPermissions {
  view: boolean;
  create: boolean;
  edit: boolean;
  delete: boolean;
}

export type EmployeePermissionMap = Record<string, ModuleActionPermissions>;
export type GlobalModuleAvailability = Record<string, boolean>;

export type DocumentNumberType = 'quotation' | 'invoice';
export type DocumentSeparator = '-' | '/' | '';
export type DocumentSequencePlacement = 'after_date' | 'before_date';

export interface DocumentNumberingConfig {
  docType: DocumentNumberType;
  prefix: string;
  includeYear: boolean;
  includeMonth: boolean;
  separator: DocumentSeparator;
  sequenceDigits: number;
  sequencePlacement: DocumentSequencePlacement;
  suffix: string;
  startingSequence: number;
  nextSequence: number;
  resetYearly: boolean;
  lastSequenceYear?: number | null;
}

export interface AuthSession {
  authenticated: boolean;
  role: WorkspaceRole;
  userId: string;
  counsellorId?: string;
  name: string;
  email: string;
}
