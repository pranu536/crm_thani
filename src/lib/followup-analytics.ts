import type { Counsellor, Customer, FollowUp, Lead, LeadStage } from '@/types';

export type FollowUpBucket = 'overdue' | 'due_today' | 'completed_today' | 'upcoming' | 'unscheduled';

export interface LeadFollowUpTrackingItem {
  lead: Lead;
  bucket: FollowUpBucket;
  statusLabel: 'Overdue' | 'Due Today' | 'Completed' | 'Scheduled' | 'Unscheduled';
  scheduledDate: string;
  scheduledTime: string;
  overdueMinutes: number;
  overdueLabel: string;
  overdueDaysExact: number;
  lastRemark: string;
  latestCompletedFollowUp?: FollowUp;
  activeFollowUp?: FollowUp;
  employeeName: string;
}

export interface LeadFollowUpFilterSets {
  trackingByLeadId: Map<string, LeadFollowUpTrackingItem>;
  todayIds: Set<string>;
  upcomingIds: Set<string>;
  overdueIds: Set<string>;
  completedIds: Set<string>;
  staleIds: Set<string>;
}

export interface SimulatedFollowUpNotification {
  id: string;
  leadId: string;
  leadName: string;
  phone: string;
  assignedCounsellorId: string;
  employeeName: string;
  priority: 'high' | 'normal';
  kind: 'first_missed' | 'second_day_escalation';
  title: string;
  message: string;
  overdueLabel: string;
  scheduledDate: string;
  scheduledTime: string;
}

export interface NoUpdateLeadItem {
  lead: Lead;
  employeeName: string;
  lastUpdatedDate: string;
  daysSinceLastUpdate: number;
}

export interface EmployeePerformanceRow {
  counsellorId: string;
  employeeName: string;
  status: Counsellor['status'];
  totalAssignedLeads: number;
  newLeads: number;
  todaysFollowUps: number;
  completedFollowUps: number;
  missedFollowUps: number;
  overdueLeads: number;
  convertedLeads: number;
  lostLeads: number;
  conversionPercentage: number;
}

export interface EmployeeDailyReportRow {
  counsellorId: string;
  employeeName: string;
  totalLeadsAssigned: number;
  newLeadsAdded: number;
  callsMade: number;
  whatsappFollowUps: number;
  followUpsCompleted: number;
  missedFollowUps: number;
  leadsConverted: number;
  leadsLost: number;
  pendingFollowUps: number;
}

/**
 * Normalizes a phone number to comparable digits so duplicate leads with
 * spaces, hyphens, parentheses, or +country prefixes are caught reliably.
 */
export function isValidPersonName(name?: string): boolean {
  const trimmed = (name ?? '').trim();
  if (trimmed.length < 2) return false;
  return /^[\p{L}]+(?:[\s'’-]+[\p{L}]+)*$/u.test(trimmed);
}

export function isValidOptionalCity(city?: string): boolean {
  if (city === undefined || city === '') return true;
  const trimmed = city.trim();
  if (trimmed.length === 0) return false;
  if (trimmed.length < 2) return false;
  return /^[\p{L}]+(?:[\s.'’,-]+[\p{L}]+)*\.?$/u.test(trimmed);
}

export function isValidOptionalNationality(val?: string): boolean {
  if (val === undefined || val === '') return true;
  const trimmed = val.trim();
  if (trimmed.length < 2) return false;
  return /^[\p{L}]+(?:[\s'’-]+[\p{L}]+)*$/u.test(trimmed);
}

export function isValidDateOfBirth(dateStr?: string, now: Date = new Date()): boolean {
  const trimmed = (dateStr ?? '').trim();
  if (!trimmed) return true;
  if (!isValidDateString(trimmed)) return false;
  const year = Number(trimmed.slice(0, 4));
  if (year < 1900 || year > now.getFullYear()) return false;
  return trimmed <= toLocalDateISO(now);
}

export function validateClientPassport(
  passport?: string,
  nationality?: string,
  options?: { existingMaskedPassport?: string }
): string | null {
  if (passport === undefined || passport === '') return null;
  if (passport.trim().length === 0) {
    return 'Passport number cannot contain only spaces.';
  }
  const trimmed = passport.trim();
  if (
    options?.existingMaskedPassport &&
    trimmed === options.existingMaskedPassport.trim() &&
    /^\*{4}[A-Za-z0-9]{1,8}$/.test(trimmed)
  ) {
    return null;
  }
  const nat = (nationality ?? '').trim().toLowerCase();
  if (nat === 'india' || nat === 'indian') {
    if (!/^[A-Z]\d{7}$/.test(trimmed)) {
      return 'Indian passport must be 1 uppercase letter followed by 7 digits (e.g. A1234567).';
    }
    return null;
  }
  if (!/^[A-Za-z0-9-]{5,15}$/.test(trimmed)) {
    return 'Passport number must be 5–15 letters or digits without invalid special characters.';
  }
  return null;
}

export function isValidOptionalAge(val?: string): boolean {
  if (val === undefined || val === '') return true;
  const trimmed = val.trim();
  if (!trimmed) return false;
  if (!/^\d{1,3}$/.test(trimmed)) return false;
  const num = Number(trimmed);
  return num >= 16 && num <= 100;
}

export function isValidOptionalPassport(val?: string): boolean {
  return validateClientPassport(val) === null;
}

export function isValidOptionalTextNoWhitespaceOnly(val?: string): boolean {
  if (val === undefined || val === '') return true;
  return val.trim().length > 0;
}

export function normalizeEmail(email?: string): string {
  return (email ?? '').trim().toLowerCase();
}

export function isValidOptionalEmail(email?: string): boolean {
  const trimmed = (email ?? '').trim();
  if (!trimmed) return true;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

export function parseTimeTo24Hour(timeStr?: string): string | null {
  const trimmed = (timeStr ?? '').trim();
  if (!trimmed) return null;

  const m24 = /^([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/.exec(trimmed);
  if (m24) {
    const hh = String(Number(m24[1])).padStart(2, '0');
    const mm = m24[2];
    return `${hh}:${mm}`;
  }

  const m12 = /^(0?[1-9]|1[0-2]):([0-5]\d)\s?(AM|PM)$/i.exec(trimmed);
  if (m12) {
    let hh = Number(m12[1]);
    const mm = m12[2];
    const period = m12[3].toUpperCase();
    if (period === 'AM') {
      if (hh === 12) hh = 0;
    } else if (hh !== 12) {
      hh += 12;
    }
    return `${String(hh).padStart(2, '0')}:${mm}`;
  }

  return null;
}

export function formatTime24To12Hour(timeStr?: string): string {
  const parsed = parseTimeTo24Hour(timeStr);
  if (!parsed) return (timeStr ?? '').trim();
  const [hStr, mStr] = parsed.split(':');
  const h = Number(hStr);
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${mStr} ${period}`;
}

export function isValidFlexibleTime(timeStr?: string): boolean {
  return parseTimeTo24Hour(timeStr) !== null;
}

export function isValidNonZeroTime(timeStr?: string): boolean {
  const parsed = parseTimeTo24Hour(timeStr);
  if (!parsed) return false;
  return parsed !== '00:00';
}

export function isValidDateString(dateStr?: string): boolean {
  const trimmed = (dateStr ?? '').trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(year, month - 1, day);
  return (
    dt.getFullYear() === year &&
    dt.getMonth() === month - 1 &&
    dt.getDate() === day
  );
}

export function isTodayOrFutureDate(dateStr?: string, now: Date = new Date()): boolean {
  if (!isValidDateString(dateStr)) return false;
  return (dateStr ?? '').trim() >= toLocalDateISO(now);
}

export function isTodayOrPastDate(dateStr?: string, now: Date = new Date()): boolean {
  if (!isValidDateString(dateStr)) return false;
  return (dateStr ?? '').trim() <= toLocalDateISO(now);
}

const CC_3_PREFIXES = [
  '971',
  '966',
  '974',
  '965',
  '968',
  '973',
  '880',
  '977',
  '975',
  '960',
  '353',
  '351',
  '358',
];
const CC_2_PREFIXES = [
  '91',
  '92',
  '94',
  '44',
  '60',
  '61',
  '64',
  '65',
  '49',
  '33',
  '39',
  '34',
  '31',
  '41',
  '43',
  '46',
  '47',
  '48',
  '81',
  '82',
  '86',
  '27',
  '20',
];

export function normalizePhoneNumber(phone: string): string {
  let digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00') && digits.length > 10) {
    digits = digits.slice(2);
  }
  if (digits.length > 10) {
    const cc3 = CC_3_PREFIXES.find(
      (cc) => digits.startsWith(cc) && digits.length - cc.length >= 7
    );
    if (cc3) {
      digits = digits.slice(cc3.length);
    } else if (digits.length === 11 && digits.startsWith('1')) {
      digits = digits.slice(1);
    } else {
      const cc2 = CC_2_PREFIXES.find(
        (cc) => digits.startsWith(cc) && digits.length - cc.length >= 7
      );
      if (cc2) {
        digits = digits.slice(cc2.length);
      } else {
        digits = digits.slice(-10);
      }
    }
  }
  digits = digits.replace(/^0+/, '') || digits;
  if (digits.length > 10) {
    digits = digits.slice(-10);
  }
  return digits;
}

export const PHONE_VALIDATION_MESSAGE = 'Phone number must contain exactly 10 digits.';
export const CLIENT_PHONE_VALIDATION_MESSAGE =
  'Enter a valid phone number (7–15 digits; optional leading +, digits, spaces, hyphens, and brackets only).';
export const EMPLOYEE_PHONE_START_MESSAGE =
  'Phone number must start with 6, 7, 8, or 9.';

export function isValidPhoneNumber(phone: string): boolean {
  if (typeof phone !== 'string') return false;
  if (!/^\d{10}$/.test(phone)) return false;
  if (/^0{10}$/.test(phone)) return false;
  return true;
}

export function isValidClientPhoneNumber(phone: string): boolean {
  if (typeof phone !== 'string') return false;
  const trimmed = phone.trim();
  if (!trimmed) return false;
  if (!/^(?:\+\s*)?[\d\s().-]+$/.test(trimmed)) return false;
  const rawDigits = trimmed.replace(/\D/g, '');
  if (rawDigits.length < 7 || rawDigits.length > 15) return false;
  if (/^0+$/.test(rawDigits)) return false;
  const normDigits = normalizePhoneNumber(trimmed);
  if (normDigits.length < 7 || normDigits.length > 15) return false;
  return true;
}

export function validateEmployeePhoneNumber(phone: string): string | null {
  if (typeof phone !== 'string' || !phone.trim()) {
    return PHONE_VALIDATION_MESSAGE;
  }
  const raw = phone;
  if (raw.trim().startsWith('+')) {
    const trimmed = raw.trim();
    if (!/^\+\s*[\d\s().-]+$/.test(trimmed)) {
      return PHONE_VALIDATION_MESSAGE;
    }
    const digits = trimmed.replace(/\D/g, '');
    if (digits.length < 7 || digits.length > 15 || /^0+$/.test(digits)) {
      return 'Enter a valid international phone number (7–15 digits).';
    }
    if (digits.startsWith('91') && digits.length >= 12) {
      const sub = digits.slice(2).replace(/^0+/, '');
      if (sub.length !== 10) return PHONE_VALIDATION_MESSAGE;
      if (!/^[6-9]\d{9}$/.test(sub)) return EMPLOYEE_PHONE_START_MESSAGE;
    }
    return null;
  }

  if (!/^\d{10}$/.test(raw)) {
    return PHONE_VALIDATION_MESSAGE;
  }
  if (!/^[6-9]\d{9}$/.test(raw)) {
    return EMPLOYEE_PHONE_START_MESSAGE;
  }
  return null;
}

export function isValidEmployeePhoneNumber(phone: string): boolean {
  return validateEmployeePhoneNumber(phone) === null;
}

export interface ContactDuplicateMatch {
  entityType: 'Lead' | 'Client';
  id: string;
  fullName: string;
  phone: string;
  email: string;
  secondaryLabel: string;
  assignedCounsellorId: string;
}

export interface ContactDuplicateResult {
  emailMatch: ContactDuplicateMatch | null;
  phoneMatch: ContactDuplicateMatch | null;
}

/**
 * Checks both normalized email and normalized phone independently across both
 * Leads and Clients. Exempts 1:1 paired Lead <-> Client conversion records so
 * editing a converted Lead/Client does not falsely collide with its own pair.
 */
export function findCrossEntityContactDuplicates(
  input: { phone?: string; email?: string },
  leads: Lead[],
  customers: Customer[],
  options?: {
    excludeLeadId?: string;
    excludeCustomerId?: string;
  }
): ContactDuplicateResult {
  const targetPhone = normalizePhoneNumber(input.phone ?? '');
  const targetEmail = normalizeEmail(input.email);
  const checkPhone = targetPhone.length >= 6;
  const checkEmail = targetEmail.length > 0;

  let excludeLeadId = options?.excludeLeadId;
  let excludeCustomerId = options?.excludeCustomerId;

  if (excludeLeadId && !excludeCustomerId) {
    const srcLead = leads.find((l) => l.id === excludeLeadId);
    if (srcLead?.convertedCustomerId) {
      excludeCustomerId = srcLead.convertedCustomerId;
    }
  }
  if (excludeCustomerId && !excludeLeadId) {
    const srcCust = customers.find((c) => c.id === excludeCustomerId);
    if (srcCust?.sourceLeadId) {
      excludeLeadId = srcCust.sourceLeadId;
    }
  }

  let emailMatch: ContactDuplicateMatch | null = null;
  let phoneMatch: ContactDuplicateMatch | null = null;

  // Prefer Clients first, then Leads, independently for email and phone
  if (checkEmail || checkPhone) {
    for (const c of customers) {
      if (excludeCustomerId && c.id === excludeCustomerId) continue;
      if (excludeLeadId && c.sourceLeadId === excludeLeadId) continue;

      if (checkEmail && !emailMatch && normalizeEmail(c.email) === targetEmail) {
        emailMatch = {
          entityType: 'Client',
          id: c.id,
          fullName: c.fullName,
          phone: c.phone,
          email: c.email,
          secondaryLabel: c.customerCode,
          assignedCounsellorId: c.assignedCounsellorId,
        };
      }
      if (checkPhone && !phoneMatch && normalizePhoneNumber(c.phone) === targetPhone) {
        phoneMatch = {
          entityType: 'Client',
          id: c.id,
          fullName: c.fullName,
          phone: c.phone,
          email: c.email,
          secondaryLabel: c.customerCode,
          assignedCounsellorId: c.assignedCounsellorId,
        };
      }
      if ((!checkEmail || emailMatch) && (!checkPhone || phoneMatch)) break;
    }

    if ((!checkEmail || !emailMatch) || (!checkPhone || !phoneMatch)) {
      for (const l of leads) {
        if (excludeLeadId && l.id === excludeLeadId) continue;
        if (excludeCustomerId && l.convertedCustomerId === excludeCustomerId) continue;

        if (checkEmail && !emailMatch && normalizeEmail(l.email) === targetEmail) {
          emailMatch = {
            entityType: 'Lead',
            id: l.id,
            fullName: l.fullName,
            phone: l.phone,
            email: l.email,
            secondaryLabel: l.stage,
            assignedCounsellorId: l.assignedCounsellorId,
          };
        }
        if (checkPhone && !phoneMatch && normalizePhoneNumber(l.phone) === targetPhone) {
          phoneMatch = {
            entityType: 'Lead',
            id: l.id,
            fullName: l.fullName,
            phone: l.phone,
            email: l.email,
            secondaryLabel: l.stage,
            assignedCounsellorId: l.assignedCounsellorId,
          };
        }
        if ((!checkEmail || emailMatch) && (!checkPhone || phoneMatch)) break;
      }
    }
  }

  return { emailMatch, phoneMatch };
}

export function findDuplicateLeadByPhone(
  phone: string,
  leads: Lead[],
  excludeLeadId?: string
): Lead | undefined {
  const target = normalizePhoneNumber(phone);
  if (target.length < 6) return undefined;
  return leads.find((lead) => {
    if (excludeLeadId && lead.id === excludeLeadId) return false;
    const normalized = normalizePhoneNumber(lead.phone);
    return normalized.length >= 6 && normalized === target;
  });
}

export function findDuplicateCustomer(
  input: { phone?: string; email?: string },
  customers: Customer[],
  excludeCustomerId?: string
): {
  customer: Customer;
  matchedBy: 'phone' | 'email';
} | null {
  const targetPhone = normalizePhoneNumber(input.phone ?? '');
  const targetEmail = normalizeEmail(input.email);

  for (const c of customers) {
    if (excludeCustomerId && c.id === excludeCustomerId) continue;
    if (targetPhone.length >= 6 && normalizePhoneNumber(c.phone) === targetPhone) {
      return { customer: c, matchedBy: 'phone' };
    }
    if (targetEmail && normalizeEmail(c.email) === targetEmail) {
      return { customer: c, matchedBy: 'email' };
    }
  }
  return null;
}

export function findDuplicateCounsellor(
  input: { phone?: string; email?: string; loginEmail?: string },
  counsellors: Counsellor[],
  excludeCounsellorId?: string
): {
  counsellor: Counsellor;
  matchedBy: 'phone' | 'email' | 'loginEmail';
} | null {
  const targetPhone = normalizePhoneNumber(input.phone ?? '');
  const targetEmail = normalizeEmail(input.email);
  const targetLoginEmail = normalizeEmail(input.loginEmail);

  for (const emp of counsellors) {
    if (excludeCounsellorId && emp.id === excludeCounsellorId) continue;
    if (targetPhone.length >= 6 && normalizePhoneNumber(emp.phone) === targetPhone) {
      return { counsellor: emp, matchedBy: 'phone' };
    }
    const empEmail = normalizeEmail(emp.email);
    const empLogin = normalizeEmail(emp.account?.loginEmail);
    if (targetEmail && (empEmail === targetEmail || (empLogin && empLogin === targetEmail))) {
      return { counsellor: emp, matchedBy: 'email' };
    }
    if (
      targetLoginEmail &&
      (empEmail === targetLoginEmail || (empLogin && empLogin === targetLoginEmail))
    ) {
      return { counsellor: emp, matchedBy: 'loginEmail' };
    }
  }
  return null;
}

export function toLocalDateISO(now: Date): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseFollowUpTimestamp(dateStr?: string, timeStr?: string): number | null {
  if (!dateStr) return null;
  const cleanTime = timeStr && /^\d{2}:\d{2}/.test(timeStr) ? timeStr.slice(0, 5) : '18:00';
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = cleanTime.split(':').map(Number);
  if (!y || !m || !d || Number.isNaN(hh) || Number.isNaN(mm)) return null;
  return new Date(y, m - 1, d, hh, mm, 0, 0).getTime();
}

export function formatOverdueDuration(overdueMinutes: number): string {
  if (overdueMinutes <= 0) return 'On time';
  const hours = Math.floor(overdueMinutes / 60);
  if (hours < 24) {
    const safeHours = Math.max(1, hours);
    return `Overdue by ${safeHours} ${safeHours === 1 ? 'hour' : 'hours'}`;
  }
  const days = Math.floor(hours / 24);
  return `Overdue by ${days} ${days === 1 ? 'day' : 'days'}`;
}

export function isTerminalLeadStage(stage: LeadStage): boolean {
  return stage === 'Converted' || stage === 'Lost';
}

export function computeLeadFollowUpItems(
  leads: Lead[],
  followUps: FollowUp[],
  getCounsellorName: (id: string) => string,
  now: Date
): LeadFollowUpTrackingItem[] {
  const todayISO = toLocalDateISO(now);
  const nowMs = now.getTime();
  const items: LeadFollowUpTrackingItem[] = [];

  for (const lead of leads) {
    if (isTerminalLeadStage(lead.stage)) continue;

    const leadFollowUps = followUps.filter(
      (f) => f.leadId === lead.id || (f.subjectType === 'Lead' && f.subjectId === lead.id)
    );

    const openFollowUps = leadFollowUps
      .filter((f) => f.status !== 'Completed')
      .sort((a, b) => {
        const aKey = `${a.followUpDate} ${a.followUpTime ?? '18:00'}`;
        const bKey = `${b.followUpDate} ${b.followUpTime ?? '18:00'}`;
        return aKey.localeCompare(bKey);
      });

    const completedFollowUps = leadFollowUps
      .filter((f) => f.status === 'Completed')
      .sort((a, b) => {
        const aKey = `${a.completedAt ?? a.followUpDate} ${a.followUpTime ?? '00:00'}`;
        const bKey = `${b.completedAt ?? b.followUpDate} ${b.followUpTime ?? '00:00'}`;
        return bKey.localeCompare(aKey);
      });

    const latestCompleted = completedFollowUps[0];
    const activeFollowUp = openFollowUps[0];
    const scheduledDate = lead.nextFollowUpAt || activeFollowUp?.followUpDate || '';
    const scheduledTime = lead.nextFollowUpTime || activeFollowUp?.followUpTime || '';

    const completedToday = completedFollowUps.some(
      (f) => (f.completedAt ?? f.followUpDate) === todayISO
    );

    const scheduledMs = parseFollowUpTimestamp(scheduledDate, scheduledTime);
    const lastRemark =
      lead.lastRemark ||
      latestCompleted?.notes ||
      activeFollowUp?.notes ||
      lead.negotiationNotes ||
      lead.notes ||
      'No remarks yet';

    let bucket: FollowUpBucket = 'unscheduled';
    let statusLabel: LeadFollowUpTrackingItem['statusLabel'] = 'Unscheduled';
    let overdueMinutes = 0;

    if (activeFollowUp?.status === 'Overdue' || (scheduledMs !== null && scheduledMs < nowMs)) {
      bucket = 'overdue';
      statusLabel = 'Overdue';
      overdueMinutes =
        scheduledMs !== null && scheduledMs < nowMs
          ? Math.max(1, Math.floor((nowMs - scheduledMs) / 60000))
          : 0;
    } else if (scheduledDate === todayISO) {
      bucket = 'due_today';
      statusLabel = 'Due Today';
    } else if (completedToday) {
      bucket = 'completed_today';
      statusLabel = 'Completed';
    } else if (scheduledDate > todayISO) {
      bucket = 'upcoming';
      statusLabel = 'Scheduled';
    }

    const overdueDaysExact = overdueMinutes / (60 * 24);
    const overdueLabel =
      bucket === 'overdue' && overdueMinutes === 0
        ? 'Overdue'
        : formatOverdueDuration(overdueMinutes);
    items.push({
      lead,
      bucket,
      statusLabel,
      scheduledDate,
      scheduledTime,
      overdueMinutes,
      overdueLabel,
      overdueDaysExact,
      lastRemark,
      latestCompletedFollowUp: latestCompleted,
      activeFollowUp,
      employeeName: getCounsellorName(lead.assignedCounsellorId),
    });
  }

  return items.sort((a, b) => {
    const rank: Record<FollowUpBucket, number> = {
      overdue: 0,
      due_today: 1,
      completed_today: 2,
      upcoming: 3,
      unscheduled: 4,
    };
    if (rank[a.bucket] !== rank[b.bucket]) {
      return rank[a.bucket] - rank[b.bucket];
    }
    const aTime = `${a.scheduledDate || '9999-12-31'} ${a.scheduledTime || '23:59'}`;
    const bTime = `${b.scheduledDate || '9999-12-31'} ${b.scheduledTime || '23:59'}`;
    return aTime.localeCompare(bTime);
  });
}

export function buildFollowUpNotifications(
  trackingItems: LeadFollowUpTrackingItem[]
): SimulatedFollowUpNotification[] {
  const overdueItems = trackingItems.filter((item) => item.bucket === 'overdue');
  return overdueItems.map((item) => {
    const isSecondDayOrMore = item.overdueDaysExact >= 1;
    return {
      id: `notif-${item.lead.id}`,
      leadId: item.lead.id,
      leadName: item.lead.fullName,
      phone: item.lead.phone,
      assignedCounsellorId: item.lead.assignedCounsellorId,
      employeeName: item.employeeName,
      priority: isSecondDayOrMore ? 'high' : 'normal',
      kind: isSecondDayOrMore ? 'second_day_escalation' : 'first_missed',
      title: isSecondDayOrMore
        ? `High Priority: 2+ Days Without Update — ${item.lead.fullName}`
        : `Missed Follow-up — ${item.lead.fullName}`,
      message: isSecondDayOrMore
        ? `${item.employeeName} has not updated ${item.lead.fullName} (${item.overdueLabel}).`
        : `Scheduled follow-up on ${item.scheduledDate}${item.scheduledTime ? ` at ${item.scheduledTime}` : ''} was missed (${item.overdueLabel}).`,
      overdueLabel: item.overdueLabel,
      scheduledDate: item.scheduledDate,
      scheduledTime: item.scheduledTime,
    };
  });
}

/**
 * Extracts a YYYY-MM-DD local calendar date string from a date-only string or ISO timestamp.
 * Date-only strings (e.g. "2026-12-27") are returned verbatim so timezone offsets do not shift them.
 */
export function extractLocalDateISO(value?: string): string | null {
  const trimmed = (value ?? '').trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return isValidDateString(trimmed) ? trimmed : null;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return toLocalDateISO(parsed);
}

function diffCalendarDays(fromDateISO: string, toDateISO: string): number {
  const [y1, m1, d1] = fromDateISO.split('-').map(Number);
  const [y2, m2, d2] = toDateISO.split('-').map(Number);
  if (!y1 || !m1 || !d1 || !y2 || !m2 || !d2) return 0;
  const fromUtc = Date.UTC(y1, m1 - 1, d1);
  const toUtc = Date.UTC(y2, m2 - 1, d2);
  return Math.floor((toUtc - fromUtc) / (1000 * 60 * 60 * 24));
}

export function getLeadsWithoutUpdates(
  leads: Lead[],
  followUps: FollowUp[],
  getCounsellorName: (id: string) => string,
  now: Date,
  minDays = 3
): NoUpdateLeadItem[] {
  const todayISO = toLocalDateISO(now);
  const result: NoUpdateLeadItem[] = [];

  for (const lead of leads) {
    if (isTerminalLeadStage(lead.stage)) continue;

    const completedDates = followUps
      .filter(
        (f) =>
          (f.leadId === lead.id || (f.subjectType === 'Lead' && f.subjectId === lead.id)) &&
          f.status === 'Completed'
      )
      .map((f) => extractLocalDateISO(f.completedAt ?? f.followUpDate))
      .filter((d): d is string => Boolean(d));

    // Prefer qualifying follow-up/contact activity dates, falling back to created/updated dates only when absent
    const activityDates = [
      extractLocalDateISO(lead.lastFollowUpAt),
      ...completedDates,
      extractLocalDateISO(lead.lastContactDate),
    ].filter((d): d is string => Boolean(d));

    const fallbackDates = [
      extractLocalDateISO(lead.createdDate),
      extractLocalDateISO(lead.updatedAt),
    ].filter((d): d is string => Boolean(d));

    const candidates = activityDates.length > 0 ? activityDates : fallbackDates;
    if (candidates.length === 0) continue;

    candidates.sort();
    const latestDateISO = candidates[candidates.length - 1];
    const diffDays = diffCalendarDays(latestDateISO, todayISO);
    if (diffDays >= minDays) {
      result.push({
        lead,
        employeeName: getCounsellorName(lead.assignedCounsellorId),
        lastUpdatedDate: latestDateISO,
        daysSinceLastUpdate: diffDays,
      });
    }
  }

  return result.sort((a, b) => b.daysSinceLastUpdate - a.daysSinceLastUpdate);
}

/**
 * Classifies leads consistently for Leads page follow-up filter chips and table/Kanban filtering.
 * Uses identical rules for both filter counts and displayed records so counts never drift.
 */
export function computeLeadFollowUpFilterSets(
  leads: Lead[],
  followUps: FollowUp[],
  getCounsellorName: (id: string) => string,
  now: Date
): LeadFollowUpFilterSets {
  const todayISO = toLocalDateISO(now);
  const items = computeLeadFollowUpItems(leads, followUps, getCounsellorName, now);
  const trackingByLeadId = new Map<string, LeadFollowUpTrackingItem>(
    items.map((item) => [item.lead.id, item])
  );

  const leadIdsWithCompletedActivity = new Set<string>();
  for (const f of followUps) {
    if (f.status !== 'Completed') continue;
    if (f.subjectType !== 'Lead' && !f.leadId) continue;
    const targetLeadId = f.leadId ?? f.subjectId;
    if (targetLeadId) leadIdsWithCompletedActivity.add(targetLeadId);
  }

  const todayIds = new Set<string>();
  const upcomingIds = new Set<string>();
  const overdueIds = new Set<string>();
  const completedIds = new Set<string>();

  for (const lead of leads) {
    if (leadIdsWithCompletedActivity.has(lead.id)) {
      completedIds.add(lead.id);
    }

    if (isTerminalLeadStage(lead.stage)) continue;

    const item = trackingByLeadId.get(lead.id);
    const scheduledDate = item?.scheduledDate || lead.nextFollowUpAt || '';
    const isExplicitlyOverdue = item?.bucket === 'overdue';

    if (isExplicitlyOverdue) {
      overdueIds.add(lead.id);
    }

    // Today: next follow-up date is today (for active leads)
    if (scheduledDate && scheduledDate === todayISO) {
      todayIds.add(lead.id);
    }

    // Upcoming: next follow-up date is in the future (active, scheduled, not overdue)
    if (scheduledDate && scheduledDate > todayISO && !isExplicitlyOverdue) {
      upcomingIds.add(lead.id);
    }
  }

  const staleIds = new Set(
    getLeadsWithoutUpdates(leads, followUps, getCounsellorName, now, 3).map(
      (s) => s.lead.id
    )
  );

  return {
    trackingByLeadId,
    todayIds,
    upcomingIds,
    overdueIds,
    completedIds,
    staleIds,
  };
}

export function computeEmployeePerformance(
  leads: Lead[],
  followUps: FollowUp[],
  counsellors: Counsellor[],
  now: Date,
  filters?: {
    fromDate?: string;
    toDate?: string;
    counsellorId?: string;
    stage?: string;
  }
): EmployeePerformanceRow[] {
  const todayISO = toLocalDateISO(now);
  const nowMs = now.getTime();
  const fromDate = filters?.fromDate || '';
  const toDate = filters?.toDate || '';

  const targetCounsellors =
    filters?.counsellorId && filters.counsellorId !== 'ALL'
      ? counsellors.filter((c) => c.id === filters.counsellorId)
      : counsellors;

  return targetCounsellors.map((emp) => {
    const empLeads = leads.filter((l) => {
      if (l.assignedCounsellorId !== emp.id) return false;
      if (fromDate && l.createdDate && l.createdDate < fromDate) return false;
      if (toDate && l.createdDate && l.createdDate > toDate) return false;
      if (filters?.stage && filters.stage !== 'ALL' && l.stage !== filters.stage) return false;
      return true;
    });

    const empLeadIds = new Set(empLeads.map((l) => l.id));
    const empFollowUps = followUps.filter((f) => {
      if (f.assignedCounsellorId !== emp.id && !(f.leadId && empLeadIds.has(f.leadId))) {
        return false;
      }
      if (fromDate && f.followUpDate < fromDate) return false;
      if (toDate && f.followUpDate > toDate) return false;
      return true;
    });

    const totalAssignedLeads = empLeads.length;
    const newLeads = empLeads.filter((l) => l.stage === 'New').length;
    const convertedLeads = empLeads.filter((l) => l.stage === 'Converted').length;
    const lostLeads = empLeads.filter((l) => l.stage === 'Lost').length;

    let overdueLeads = 0;
    let todaysFollowUps = 0;

    for (const lead of empLeads) {
      if (isTerminalLeadStage(lead.stage)) continue;
      const schedMs = parseFollowUpTimestamp(lead.nextFollowUpAt, lead.nextFollowUpTime);
      if (schedMs !== null && schedMs < nowMs) {
        overdueLeads += 1;
      }
      if (lead.nextFollowUpAt === todayISO) {
        todaysFollowUps += 1;
      }
    }

    const completedFollowUps = empFollowUps.filter((f) => f.status === 'Completed').length;
    const missedFollowUps = empFollowUps.filter((f) => {
      if (f.status === 'Completed') return false;
      const ms = parseFollowUpTimestamp(f.followUpDate, f.followUpTime);
      return ms !== null && ms < nowMs;
    }).length;

    const conversionPercentage =
      totalAssignedLeads > 0
        ? Math.round((convertedLeads / totalAssignedLeads) * 1000) / 10
        : 0;

    return {
      counsellorId: emp.id,
      employeeName: emp.name,
      status: emp.status,
      totalAssignedLeads,
      newLeads,
      todaysFollowUps,
      completedFollowUps,
      missedFollowUps: Math.max(missedFollowUps, overdueLeads),
      overdueLeads,
      convertedLeads,
      lostLeads,
      conversionPercentage,
    };
  });
}

export function computeDailySalesReport(
  leads: Lead[],
  followUps: FollowUp[],
  counsellors: Counsellor[],
  targetDate: string,
  now: Date
): { rows: EmployeeDailyReportRow[]; summary: Omit<EmployeeDailyReportRow, 'counsellorId' | 'employeeName'> } {
  const nowMs = now.getTime();
  const rows: EmployeeDailyReportRow[] = counsellors.map((emp) => {
    const empLeads = leads.filter((l) => l.assignedCounsellorId === emp.id);
    const totalLeadsAssigned = empLeads.length;
    const newLeadsAdded = empLeads.filter((l) => l.createdDate === targetDate).length;
    const leadsConverted = empLeads.filter((l) => l.convertedAt === targetDate).length;
    const leadsLost = empLeads.filter((l) => l.lostAt === targetDate).length;

    const completedForDay = followUps.filter(
      (f) =>
        f.assignedCounsellorId === emp.id &&
        f.status === 'Completed' &&
        (f.completedAt ?? f.followUpDate) === targetDate
    );

    const callsMade = completedForDay.filter(
      (f) => f.type === 'Call' || f.type === 'Phone Call'
    ).length;
    const whatsappFollowUps = completedForDay.filter((f) => f.type === 'WhatsApp').length;
    const followUpsCompleted = completedForDay.length;

    const scheduledForDay = empLeads.filter(
      (l) => !isTerminalLeadStage(l.stage) && l.nextFollowUpAt === targetDate
    );
    const missedFollowUps = scheduledForDay.filter((l) => {
      const ms = parseFollowUpTimestamp(l.nextFollowUpAt, l.nextFollowUpTime);
      return ms !== null && ms < nowMs;
    }).length;
    const pendingFollowUps = scheduledForDay.length - missedFollowUps;

    return {
      counsellorId: emp.id,
      employeeName: emp.name,
      totalLeadsAssigned,
      newLeadsAdded,
      callsMade,
      whatsappFollowUps,
      followUpsCompleted,
      missedFollowUps,
      leadsConverted,
      leadsLost,
      pendingFollowUps,
    };
  });

  const summary = rows.reduce(
    (acc, r) => ({
      totalLeadsAssigned: acc.totalLeadsAssigned + r.totalLeadsAssigned,
      newLeadsAdded: acc.newLeadsAdded + r.newLeadsAdded,
      callsMade: acc.callsMade + r.callsMade,
      whatsappFollowUps: acc.whatsappFollowUps + r.whatsappFollowUps,
      followUpsCompleted: acc.followUpsCompleted + r.followUpsCompleted,
      missedFollowUps: acc.missedFollowUps + r.missedFollowUps,
      leadsConverted: acc.leadsConverted + r.leadsConverted,
      leadsLost: acc.leadsLost + r.leadsLost,
      pendingFollowUps: acc.pendingFollowUps + r.pendingFollowUps,
    }),
    {
      totalLeadsAssigned: 0,
      newLeadsAdded: 0,
      callsMade: 0,
      whatsappFollowUps: 0,
      followUpsCompleted: 0,
      missedFollowUps: 0,
      leadsConverted: 0,
      leadsLost: 0,
      pendingFollowUps: 0,
    }
  );

  return { rows, summary };
}

export function computeNewLeadsTodayCount(leads: Lead[], now: Date): number {
  const todayISO = toLocalDateISO(now);
  return leads.filter(
    (l) => l.createdDate === todayISO || (l.createdAt ?? '').slice(0, 10) === todayISO
  ).length;
}

export function computeMonthlyConversions(
  leads: Lead[],
  monthYYYYMM: string
): {
  month: string;
  convertedCount: number;
  convertedLeads: Lead[];
  totalCreatedInMonth: number;
} {
  if (!monthYYYYMM) {
    return {
      month: '',
      convertedCount: 0,
      convertedLeads: [],
      totalCreatedInMonth: 0,
    };
  }
  const convertedLeads = leads.filter((l) => {
    const isConverted = l.stage === 'Converted' || l.status === 'Converted';
    if (!isConverted) return false;
    return (l.convertedAt ?? '').slice(0, 7) === monthYYYYMM;
  });
  const totalCreatedInMonth = leads.filter(
    (l) => (l.createdDate || (l.createdAt ?? '').slice(0, 10)).slice(0, 7) === monthYYYYMM
  ).length;
  return {
    month: monthYYYYMM,
    convertedCount: convertedLeads.length,
    convertedLeads,
    totalCreatedInMonth,
  };
}

export function findDuplicateFollowUpActivity(
  followUps: FollowUp[],
  candidate: {
    leadId: string;
    activityDate: string;
    activityTime: string;
    type: string;
    remarks: string;
    outcome: string;
    newStage: string;
  }
): FollowUp | undefined {
  const normRemarks = candidate.remarks.trim().toLowerCase();
  const normOutcome = candidate.outcome.trim().toLowerCase();
  const normTime = candidate.activityTime.trim();

  return followUps.find((f) => {
    if (f.status !== 'Completed') return false;
    const matchesLead =
      f.leadId === candidate.leadId ||
      (f.subjectType === 'Lead' && f.subjectId === candidate.leadId);
    if (!matchesLead) return false;
    if ((f.completedAt ?? f.followUpDate) !== candidate.activityDate) return false;
    if ((f.followUpTime ?? '').trim() !== normTime) return false;
    if (f.type !== candidate.type) return false;
    if (f.notes.trim().toLowerCase() !== normRemarks) return false;
    if ((f.outcome ?? '').trim().toLowerCase() !== normOutcome) return false;
    if (f.newStage && f.newStage !== candidate.newStage) return false;
    return true;
  });
}

export interface PortfolioSummaryCounts {
  totalLeads: number;
  assignedLeadsTotal: number;
  assignedActiveLeads: number;
  assignedClosedLeads: number;
  unassignedLeads: number;
  totalClients: number;
  activeClients: number;
  managedClients: number;
  assignedClientsTotal: number;
  unassignedClients: number;
}

/**
 * Computes consistent CRM-wide Lead and Client portfolio metrics.
 * "Managed Clients" counts Active clients assigned to an employee (so unassigned
 * or closed client records never inflate employee portfolio totals).
 */
export function computePortfolioSummaryCounts(
  leads: Lead[],
  customers: Customer[],
  counsellors: Counsellor[]
): PortfolioSummaryCounts {
  const counsellorIdSet = new Set(counsellors.map((c) => c.id));

  let assignedLeadsTotal = 0;
  let assignedActiveLeads = 0;
  for (const lead of leads) {
    if (lead.assignedCounsellorId && counsellorIdSet.has(lead.assignedCounsellorId)) {
      assignedLeadsTotal += 1;
      if (!isTerminalLeadStage(lead.stage)) {
        assignedActiveLeads += 1;
      }
    }
  }

  let activeClients = 0;
  let managedClients = 0;
  let assignedClientsTotal = 0;
  for (const customer of customers) {
    if (customer.status === 'Active') {
      activeClients += 1;
    }
    const isAssigned =
      Boolean(customer.assignedCounsellorId) &&
      counsellorIdSet.has(customer.assignedCounsellorId);
    if (isAssigned) {
      assignedClientsTotal += 1;
      if (customer.status === 'Active') {
        managedClients += 1;
      }
    }
  }

  return {
    totalLeads: leads.length,
    assignedLeadsTotal,
    assignedActiveLeads,
    assignedClosedLeads: assignedLeadsTotal - assignedActiveLeads,
    unassignedLeads: leads.length - assignedLeadsTotal,
    totalClients: customers.length,
    activeClients,
    managedClients,
    assignedClientsTotal,
    unassignedClients: customers.length - assignedClientsTotal,
  };
}
