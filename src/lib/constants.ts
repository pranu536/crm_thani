import type {
  AppointmentStatus,
  AppointmentType,
  CounsellorStatus,
  CustomerStatus,
  FollowUpOutcome,
  FollowUpStatus,
  FollowUpType,
  ImmigrationJourneyStep,
  ImmigrationServiceCategory,
  InvoiceStatus,
  LeadSource,
  LeadStage,
  LeadStatus,
  LostReason,
  PaymentMethod,
  QuotationStatus,
  ServiceCategoryConfig,
} from '@/types';

export const APP_BRAND = {
  name: 'Thani Immigrations',
  legalName: 'Thani Visas and Immigrations Services Pvt Ltd',
  subtitle: 'Consultancy CRM',
  tagline: 'Premium Visa & Immigration Consultancy',
  phone: '+91 9060381010',
  email: 'Info@thaniimmigrations.com',
  hours: 'Monday to Saturday: 9:30 AM – 6:30 PM IST',
  address:
    'Manjeera Trinity Corporate, next to Lulu Mall, Kukatpally Housing Board Colony, KPHB Phase 3, Kukatpally, Hyderabad, Telangana 500072',
};

export const DESTINATION_COUNTRIES = [
  'Canada',
  'Australia',
  'Germany',
  'United Kingdom',
  'United States',
  'New Zealand',
  'United Arab Emirates',
  'Denmark',
  'Ireland',
  'Hong Kong',
  'South Africa',
  'Schengen Countries',
] as const;

export const IMMIGRATION_SERVICES: ImmigrationServiceCategory[] = [
  'Permanent Residency',
  'Study Abroad',
  'Work Permits',
  'Job Seeker Visas',
  'Visit Visas',
  'Schengen Visas',
  'Investor and Business Visas',
  'Resume Marketing',
  'Coaching and Training',
  'Tours and Ticketing',
];

export const DEFAULT_SERVICE_CATALOG: ServiceCategoryConfig[] = [
  {
    id: 'svc-pr',
    name: 'Permanent Residency',
    description: 'Points-based PR assessment, profile filing, and family settlement.',
    subcategories: [
      'Canada Express Entry (FSW / CEC)',
      'Canada Provincial Nominee Program (PNP)',
      'Australia Skilled Independent (Subclass 189)',
      'Australia State Nominated (Subclass 190 / 491)',
      'Germany EU Blue Card Settlement',
      'New Zealand Skilled Migrant Category (SMC)',
    ],
    enabled: true,
  },
  {
    id: 'svc-study',
    name: 'Study Abroad',
    description: 'Course matching, university admissions, and student visa lodgement.',
    subcategories: [
      'USA F-1 Academic Student Visa',
      'UK Student Route & Graduate Route (PSW)',
      'Canada Study Permit & PGWP',
      'Australia Student Visa (Subclass 500)',
      'Germany Tuition-Free University Visa',
      'Ireland & Europe Higher Education',
    ],
    enabled: true,
  },
  {
    id: 'svc-work',
    name: 'Work Permits',
    description: 'Employer-sponsored and open employment visa authorizations.',
    subcategories: [
      'Germany Opportunity Card (Chancenkarte)',
      'Canada Work Permit (LMIA / Open)',
      'Australia TSS Visa (Subclass 482 / 186)',
      'UK Skilled Worker Visa',
      'USA H-1B Specialty Occupation',
    ],
    enabled: true,
  },
  {
    id: 'svc-jobseeker',
    name: 'Job Seeker Visas',
    description: 'Entry permits for skilled talent seeking overseas employment in-country.',
    subcategories: [
      'Germany Job Seeker (Opportunity Card)',
      'Austria Red-White-Red Job Seeker',
      'Portugal Job Seeker Visa',
      'Sweden Job Seeker Permit',
      'Norway Job Seeker Permit',
      'UAE Job Seeker Visa',
    ],
    enabled: true,
  },
  {
    id: 'svc-visit',
    name: 'Visit Visas',
    description: 'Tourist, family visit, and temporary business travel documentation.',
    subcategories: [
      'USA B1/B2 Visitor Visa',
      'UK Standard Visitor Visa',
      'Canada Temporary Resident Visa (TRV)',
      'Australia Tourist / Visitor Visa (Subclass 600)',
    ],
    enabled: true,
  },
  {
    id: 'svc-schengen',
    name: 'Schengen Visas',
    description: 'Short-stay Type C travel authorization across 29 European countries.',
    subcategories: [
      'Tourism & Holiday (Type C)',
      'Family & Friends Visit (Type C)',
      'Business Conference & Trade Fair (Type C)',
    ],
    enabled: true,
  },
  {
    id: 'svc-investor',
    name: 'Investor and Business Visas',
    description: 'Residency by investment, founder, and entrepreneur pathways.',
    subcategories: [
      'UAE 10-Year Golden Visa',
      'UK Innovator Founder Visa',
      'USA EB-5 Immigrant Investor Program',
      'Canada Start-Up Visa (SUV) & PNP Entrepreneur',
    ],
    enabled: true,
  },
  {
    id: 'svc-resume',
    name: 'Resume Marketing',
    description: 'Country-standard CV rewrites, ATS optimization, and LinkedIn branding.',
    subcategories: [
      'Canada / USA ATS Resume & LinkedIn',
      'Germany / Europe Europass & Cover Letter',
      'UK / Australia / NZ Executive CV Package',
      'UAE / Singapore International CV Marketing',
    ],
    enabled: true,
  },
  {
    id: 'svc-coaching',
    name: 'Coaching and Training',
    description: 'Test preparation and foreign language training with mock tests.',
    subcategories: [
      'IELTS Coaching (Academic / General)',
      'PTE Academic Coaching',
      'TOEFL iBT Coaching',
      'Duolingo English Test Coaching',
      'GRE Coaching',
      'GMAT Coaching',
      'German Language Training (A1–B2)',
    ],
    enabled: true,
  },
  {
    id: 'svc-tours',
    name: 'Tours and Ticketing',
    description: 'End-to-end holiday itineraries, air ticketing, hotels, insurance & forex.',
    subcategories: [
      'Europe & UK Holiday Package',
      'Dubai / UAE Package',
      'Singapore / Malaysia / Thailand Package',
      'USA / Canada Customized Travel',
      'Air Ticketing, Hotel & Travel Insurance',
    ],
    enabled: true,
  },
];

export const EXPERIENCE_LEVELS = [
  'Fresher',
  '1–2 years',
  '3–5 years',
  '5–7 years',
  '7+ years',
] as const;

export const QUALIFICATION_LEVELS = [
  'High School / 12th',
  'Diploma',
  "Bachelor's",
  "Master's",
  'Ph.D.',
] as const;

export const DEFAULT_IMMIGRATION_JOURNEY: ImmigrationJourneyStep[] = [
  {
    id: 'step-1',
    order: 1,
    title: 'Counselling and Consultation',
    description: 'Assess profile goals, preferred destinations, and visa pathways.',
    enabled: true,
  },
  {
    id: 'step-2',
    order: 2,
    title: 'Eligibility Check',
    description: 'Evaluate points, credentials, language readiness, and criteria.',
    enabled: true,
  },
  {
    id: 'step-3',
    order: 3,
    title: 'Start the Process',
    // Quotations temporarily disabled: approve service scope wording instead of quotation
    description: 'Confirm service scope, issue retainer invoice, and onboard client.',
    enabled: true,
  },
  {
    id: 'step-4',
    order: 4,
    title: 'Documents Preparation',
    description: 'Compile, verify, and organize required immigration documentation.',
    enabled: true,
  },
  {
    id: 'step-5',
    order: 5,
    title: 'Application Submission',
    description: 'Review final forms and lodge the visa or permit application.',
    enabled: true,
  },
  {
    id: 'step-6',
    order: 6,
    title: 'Interview Preparation',
    description: 'Conduct mock interviews and readiness coaching where applicable.',
    enabled: true,
  },
  {
    id: 'step-7',
    order: 7,
    title: 'Visa Approval and Departure',
    description: 'Confirm outcome, pre-departure briefing, and relocation support.',
    enabled: true,
  },
];

export const VISA_TYPES = [
  'Skilled Worker (PR)',
  'Student Visa',
  'Work Permit',
  'Job Seeker Visa',
  'Visit / Tourist Visa',
  'Investor & Business Visa',
  'Employer Sponsored',
  'Family Sponsorship',
  'Language Coaching Program',
] as const;

const ACTIVE_LEAD_STAGES: LeadStage[] = [
  'New',
  'Contacted',
  'Interested',
  'Documents Pending',
  'Payment Pending',
];

export const ALLOWED_STAGE_TRANSITIONS: Record<LeadStage, LeadStage[]> = {
  New: [...ACTIVE_LEAD_STAGES.filter((s) => s !== 'New'), 'Converted', 'Lost'],
  Contacted: [...ACTIVE_LEAD_STAGES.filter((s) => s !== 'Contacted'), 'Converted', 'Lost'],
  Interested: [...ACTIVE_LEAD_STAGES.filter((s) => s !== 'Interested'), 'Converted', 'Lost'],
  'Documents Pending': [
    ...ACTIVE_LEAD_STAGES.filter((s) => s !== 'Documents Pending'),
    'Converted',
    'Lost',
  ],
  'Payment Pending': [
    ...ACTIVE_LEAD_STAGES.filter((s) => s !== 'Payment Pending'),
    'Converted',
    'Lost',
  ],
  Converted: [],
  Lost: [],
};

export const LEAD_STAGES: Array<{
  id: LeadStage;
  title: string;
  description: string;
  accentClass: string;
  badgeClass: string;
}> = [
  {
    id: 'New',
    title: 'New',
    description: 'Newly created leads awaiting first contact',
    accentClass: 'border-t-blue-600',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  {
    id: 'Contacted',
    title: 'Contacted',
    description: 'Initial call or WhatsApp outreach initiated',
    accentClass: 'border-t-sky-500',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  {
    id: 'Interested',
    title: 'Interested',
    description: 'Prospect expressed interest and is evaluating options',
    accentClass: 'border-t-indigo-600',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  {
    id: 'Documents Pending',
    title: 'Documents Pending',
    description: 'Awaiting eligibility or application documents',
    accentClass: 'border-t-amber-500',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  {
    id: 'Payment Pending',
    title: 'Payment Pending',
    description: 'Awaiting fee confirmation or payment clearance',
    accentClass: 'border-t-orange-500',
    badgeClass: 'bg-orange-50 text-orange-700 border-orange-200',
  },
  {
    id: 'Converted',
    title: 'Converted',
    description: 'Confirmed leads converted into client profiles',
    accentClass: 'border-t-emerald-600',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  {
    id: 'Lost',
    title: 'Lost',
    description: 'Closed unsuccessful leads with mandatory reason',
    accentClass: 'border-t-rose-600',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
];

export const LEAD_STAGE_LABELS: Record<LeadStage, string> = {
  New: 'New',
  Contacted: 'Contacted',
  Interested: 'Interested',
  'Documents Pending': 'Documents Pending',
  'Payment Pending': 'Payment Pending',
  Converted: 'Converted',
  Lost: 'Lost',
};

export function formatLeadStageLabel(stage: LeadStage | string): string {
  return LEAD_STAGE_LABELS[stage as LeadStage] ?? stage;
}

export function formatLeadStatusLabel(status: LeadStatus | string): string {
  return status;
}

export const LOST_REASONS: LostReason[] = [
  'Budget Issues',
  'Not Interested',
  'Competitor Selected',
  'Visa Eligibility Issues',
  'Documentation Issues',
  'No Response',
  'Changed Plans',
  'Other',
];

export const LEAD_FOLLOW_UP_TYPES: FollowUpType[] = [
  'Call',
  'WhatsApp',
  'Meeting',
  'Other',
];

export const FOLLOW_UP_OUTCOMES: FollowUpOutcome[] = [
  'Connected / Interested',
  'Callback Requested',
  'Documents Requested',
  'Payment Pending',
  'No Answer',
  'Busy / Call Later',
  'Not Interested',
  'Converted',
  'Other',
];

export const LEAD_STATUSES: LeadStatus[] = [
  'New',
  'Contacted',
  'Interested',
  'Documents Pending',
  'Payment Pending',
  'Qualified',
  'Converted',
  'Not Interested',
  'Unreachable',
  'Lost',
];

export const LEAD_SOURCES: LeadSource[] = [
  'Website',
  'Referral',
  'Partner Agency',
  'Instagram',
  'Facebook',
  'YouTube',
  'Google',
  'Walk-in',
];

export const CUSTOMER_STATUSES: CustomerStatus[] = [
  'Active',
  'On Hold',
  'Completed',
  'Inactive',
];

export const COUNSELLOR_STATUSES: CounsellorStatus[] = [
  'Active',
  'On Leave',
  'Inactive',
];

export const APPOINTMENT_TYPES: AppointmentType[] = [
  'Initial Consultation',
  'Follow-up Consultation',
  'Document Verification',
  'Application Review',
];

export const APPOINTMENT_STATUSES: AppointmentStatus[] = [
  'Scheduled',
  'Completed',
  'Cancelled',
  'Rescheduled',
];

export const FOLLOW_UP_STATUSES: FollowUpStatus[] = [
  'Pending',
  'Completed',
  'Overdue',
];

export const FOLLOW_UP_TYPES: FollowUpType[] = [
  'Phone Call',
  'WhatsApp',
  'Email',
  'Meeting',
  'Video Meeting',
  'In-Person',
  'Other',
];

export const QUOTATION_STATUSES: QuotationStatus[] = [
  'Draft',
  'Sent',
  'Accepted',
  'Rejected',
  'Expired',
];

export const INVOICE_STATUSES: InvoiceStatus[] = [
  'Paid',
  'Partially Paid',
  'Pending',
  'Overdue',
];

export const PAYMENT_METHODS: PaymentMethod[] = [
  'Bank Transfer',
  'Credit Card',
  'Wire Transfer',
  'Online Portal',
  'Cheque',
];

export const NAV_ITEMS = [
  { label: 'Dashboard', href: '/', icon: 'LayoutDashboard' },
  { label: 'Leads', href: '/leads', icon: 'UserPlus' },
  { label: 'Clients', href: '/clients', icon: 'Users' },
  { label: 'Employees', href: '/employees', icon: 'UserCheck' },
  // Temporarily disabled Quotations module navigation
  // { label: 'Quotations', href: '/quotations', icon: 'FileSpreadsheet' },
  { label: 'Invoices', href: '/invoices', icon: 'Receipt' },
  { label: 'Appointments', href: '/appointments', icon: 'CalendarDays' },
  { label: 'Reports', href: '/reports', icon: 'BarChart3' },
  { label: 'Settings', href: '/settings', icon: 'Settings' },
] as const;

export const THEME_STORAGE_KEY = 'thani-immigrations-theme';

export const STATUS_BADGE_MAP: Record<string, string> = {
  // Green / Success
  Won: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70',
  Converted: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70',
  Completed: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70',
  Accepted: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70',
  Paid: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70',
  Active: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70',

  // Blue / Primary / Info
  New: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/70',
  Interested: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/70',
  Qualified: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/70',
  Sent: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/70',
  Scheduled: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/70',
  Contacted: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/70',

  // Orange / Warning / Pending
  'Documents Pending': 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70',
  'Payment Pending': 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800/70',
  'Due Today': 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800/70',
  Pending: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70',
  'On Hold': 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70',
  'On Leave': 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70',
  Rescheduled: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70',
  'Partially Paid': 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70',

  // Red / Danger / Rejected / Overdue
  Rejected: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70',
  Overdue: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70',
  Lost: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70',
  Cancelled: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70',
  Expired: 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800/70',

  // Neutral / Slate
  Draft: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  'Not Interested': 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  Unreachable: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  Inactive: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
};
