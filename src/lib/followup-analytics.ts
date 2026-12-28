import type { Counsellor, FollowUp, Lead, LeadStage } from '@/types';

export type FollowUpBucket = 'overdue' | 'due_today' | 'completed_today' | 'upcoming' | 'unscheduled';

export interface LeadFollowUpTrackingItem {
  lead: Lead;
  bucket: FollowUpBucket;
  statusLabel: 'Overdue' | 'Due Today' | 'Completed' | 'Scheduled';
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
export function normalizePhoneNumber(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length > 10) {
    return digits.slice(-10);
  }
  return digits;
}

export function isValidPhoneNumber(phone: string): boolean {
  const trimmed = phone.trim();
  if (!trimmed) return false;
  if (!/^[+\d\s().-]+$/.test(trimmed)) return false;
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) return false;
  if (/^0+$/.test(digits)) return false;
  return true;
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
    let statusLabel: LeadFollowUpTrackingItem['statusLabel'] = 'Scheduled';
    let overdueMinutes = 0;

    if (scheduledMs !== null && scheduledMs < nowMs) {
      bucket = 'overdue';
      statusLabel = 'Overdue';
      overdueMinutes = Math.max(1, Math.floor((nowMs - scheduledMs) / 60000));
    } else if (scheduledDate === todayISO) {
      bucket = 'due_today';
      statusLabel = 'Due Today';
    } else if (completedToday) {
      bucket = 'completed_today';
      statusLabel = 'Completed';
    } else if (scheduledDate > todayISO) {
      bucket = 'upcoming';
      statusLabel = 'Scheduled';
    } else if (completedFollowUps.length > 0) {
      bucket = 'upcoming';
      statusLabel = 'Scheduled';
    }

    const overdueDaysExact = overdueMinutes / (60 * 24);
    items.push({
      lead,
      bucket,
      statusLabel,
      scheduledDate,
      scheduledTime,
      overdueMinutes,
      overdueLabel: formatOverdueDuration(overdueMinutes),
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

export function getLeadsWithoutUpdates(
  leads: Lead[],
  followUps: FollowUp[],
  getCounsellorName: (id: string) => string,
  now: Date,
  minDays = 3
): NoUpdateLeadItem[] {
  const nowMs = now.getTime();
  const result: NoUpdateLeadItem[] = [];

  for (const lead of leads) {
    if (isTerminalLeadStage(lead.stage)) continue;

    const completedDates = followUps
      .filter(
        (f) =>
          (f.leadId === lead.id || (f.subjectType === 'Lead' && f.subjectId === lead.id)) &&
          f.status === 'Completed'
      )
      .map((f) => f.completedAt ?? f.followUpDate)
      .filter(Boolean)
      .sort()
      .reverse();

    const latestTimestampCandidate =
      lead.lastFollowUpAt ||
      (completedDates[0] ? `${completedDates[0]}T12:00:00` : undefined) ||
      (lead.lastContactDate ? `${lead.lastContactDate}T12:00:00` : undefined) ||
      (lead.updatedAt ? `${lead.updatedAt}T12:00:00` : undefined) ||
      (lead.createdDate ? `${lead.createdDate}T12:00:00` : undefined);

    if (!latestTimestampCandidate) continue;
    const parsed = new Date(latestTimestampCandidate).getTime();
    if (Number.isNaN(parsed)) continue;

    const diffDays = Math.floor((nowMs - parsed) / (1000 * 60 * 60 * 24));
    if (diffDays >= minDays) {
      result.push({
        lead,
        employeeName: getCounsellorName(lead.assignedCounsellorId),
        lastUpdatedDate: latestTimestampCandidate.slice(0, 10),
        daysSinceLastUpdate: diffDays,
      });
    }
  }

  return result.sort((a, b) => b.daysSinceLastUpdate - a.daysSinceLastUpdate);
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
