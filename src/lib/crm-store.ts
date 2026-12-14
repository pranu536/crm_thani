'use client';

import type {
  Appointment,
  Counsellor,
  Customer,
  FollowUp,
  Invoice,
  Lead,
  Quotation,
} from '@/types';

export interface LegacyCRMExport {
  leads: Lead[];
  customers: Customer[];
  counsellors: Counsellor[];
  quotations: Quotation[];
  invoices: Invoice[];
  appointments: Appointment[];
  followUps: FollowUp[];
}

const STORAGE_KEY = 'thani-immigrations-crm-state-v1';
const LEGACY_STORAGE_KEY = 'meridian-crm-state-v1';

/**
 * Reads any legacy localStorage records created prior to the Supabase integration
 * so an Admin can optionally migrate them into the Supabase database once.
 */
export function readLegacyLocalCRMData(): LegacyCRMExport | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEY) ??
      window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LegacyCRMExport>;
    const leads = Array.isArray(parsed.leads) ? parsed.leads : [];
    const customers = Array.isArray(parsed.customers) ? parsed.customers : [];
    const counsellors = Array.isArray(parsed.counsellors) ? parsed.counsellors : [];
    const quotations = Array.isArray(parsed.quotations) ? parsed.quotations : [];
    const invoices = Array.isArray(parsed.invoices) ? parsed.invoices : [];
    const appointments = Array.isArray(parsed.appointments) ? parsed.appointments : [];
    const followUps = Array.isArray(parsed.followUps) ? parsed.followUps : [];

    const total =
      leads.length +
      customers.length +
      counsellors.length +
      quotations.length +
      invoices.length +
      appointments.length +
      followUps.length;

    if (total === 0) return null;
    return { leads, customers, counsellors, quotations, invoices, appointments, followUps };
  } catch {
    return null;
  }
}

export function clearLegacyLocalCRMData(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // Ignore storage cleanup error
  }
}
