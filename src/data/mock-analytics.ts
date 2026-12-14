import {
  APP_BRAND,
  DEFAULT_IMMIGRATION_JOURNEY,
  DEFAULT_SERVICE_CATALOG,
} from '@/lib/constants';
import type { ActivityItem, AppSettings, DashboardAnalytics } from '@/types';

export const mockAnalytics: DashboardAnalytics = {
  leadsOverTime: [],
  monthlyRevenue: [],
};

export const mockActivities: ActivityItem[] = [];

export const defaultSettings: AppSettings = {
  general: {
    workspaceName: 'Thani Immigrations CRM',
    timezone: 'Asia/Kolkata (IST)',
    currency: 'INR',
    dateFormat: 'MMM DD, YYYY',
    demoBannerVisible: false,
  },
  company: {
    companyName: APP_BRAND.legalName,
    registrationNumber: '',
    supportEmail: APP_BRAND.email,
    phone: APP_BRAND.phone,
    address: APP_BRAND.address,
  },
  notifications: {
    newLeadAlert: true,
    appointmentReminders: true,
    overdueFollowUpDigest: true,
    quotationExpiryAlerts: true,
    invoiceReceipts: false,
  },
  display: {
    compactTables: false,
    showBreadcrumbs: true,
    defaultPageSize: 10,
    sidebarDefaultCollapsed: false,
  },
  application: {
    autoAssignCounsellor: true,
    requirePassportMasking: true,
    defaultVisaDestinations: [
      'Canada',
      'Australia',
      'Germany',
      'United Kingdom',
      'United States',
      'United Arab Emirates',
    ],
    defaultServiceCategory: 'Permanent Residency',
    quotationValidityDays: 14,
    invoiceDueDays: 14,
  },
  appearance: {
    activeRole: 'Admin',
    roleThemes: {
      Admin: 'light',
      Employee: 'light',
    },
    userThemes: {
      admin: 'light',
    },
  },
  security: {
    adminLoginEmail: '',
    adminPassword: '',
  },
  serviceCatalog: DEFAULT_SERVICE_CATALOG,
  immigrationJourney: DEFAULT_IMMIGRATION_JOURNEY,
};
