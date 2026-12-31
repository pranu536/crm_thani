'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Clock,
  Eye,
  Phone,
  Search,
  UserCheck,
} from 'lucide-react';
import type { FollowUp, Lead } from '@/types';
import {
  buildFollowUpNotifications,
  computeEmployeePerformance,
  computeLeadFollowUpItems,
  getLeadsWithoutUpdates,
} from '@/lib/followup-analytics';
import { LEAD_STAGES } from '@/lib/constants';
import { useCRM } from '@/context/crm-context';
import { useIsClient } from '@/lib/hooks';
import { formatDate, cn } from '@/lib/utils';
import { formatPhoneForDisplay, matchesPhoneSearch } from '@/lib/phone';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { StatusBadge } from '@/components/shared/status-badge';
import { NoticeBanner } from '@/components/shared/notice-banner';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { LeadDetailDialog } from '@/components/leads/lead-detail-dialog';
import { LeadFollowUpDialog } from '@/components/leads/lead-followup-dialog';
import { LeadFormDialog } from '@/components/leads/lead-form-dialog';
import { LostReasonDialog } from '@/components/leads/lost-reason-dialog';
import { LeadReassignDialog } from '@/components/leads/lead-reassign-dialog';

export function FollowUpMonitoringSections() {
  const {
    leads,
    followUps,
    counsellors,
    permissions,
    currentCounsellor,
    getCounsellorName,
    findMatchingCustomerForLead,
    convertLeadToCustomer,
  } = useCRM();
  const isClient = useIsClient();

  const [missedSearch, setMissedSearch] = useState('');
  const [missedEmployeeFilter, setMissedEmployeeFilter] = useState('ALL');
  const [missedStageFilter, setMissedStageFilter] = useState('ALL');
  const [todayEmployeeFilter, setTodayEmployeeFilter] = useState('ALL');
  const [todayStatusFilter, setTodayStatusFilter] = useState<'ALL' | 'overdue' | 'due_today' | 'completed_today'>('ALL');
  const [alertsDismissed, setAlertsDismissed] = useState(false);

  const [viewingLead, setViewingLead] = useState<Lead | null>(null);
  const [editingLead, setEditingLead] = useState<Lead | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [confirmingLead, setConfirmingLead] = useState<Lead | null>(null);
  const [lostLead, setLostLead] = useState<Lead | null>(null);
  const [reassignLead, setReassignLead] = useState<Lead | null>(null);
  const [followUpTarget, setFollowUpTarget] = useState<{
    lead: Lead;
    followUp: FollowUp | null;
  } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const now = useMemo(
    () => (isClient ? new Date() : new Date('2026-12-01T10:00:00')),
    [isClient]
  );

  const trackingItems = useMemo(
    () => computeLeadFollowUpItems(leads, followUps, getCounsellorName, now),
    [leads, followUps, getCounsellorName, now]
  );

  const overdueItems = useMemo(
    () => trackingItems.filter((item) => item.bucket === 'overdue'),
    [trackingItems]
  );

  const todaysFollowUpItems = useMemo(
    () =>
      trackingItems.filter(
        (item) =>
          item.bucket === 'overdue' ||
          item.bucket === 'due_today' ||
          item.bucket === 'completed_today'
      ),
    [trackingItems]
  );

  const notifications = useMemo(
    () => buildFollowUpNotifications(trackingItems),
    [trackingItems]
  );

  const escalatedNotifications = useMemo(
    () => notifications.filter((n) => n.kind === 'second_day_escalation'),
    [notifications]
  );

  const staleLeads = useMemo(
    () => getLeadsWithoutUpdates(leads, followUps, getCounsellorName, now, 3),
    [leads, followUps, getCounsellorName, now]
  );

  const employeeSelfSummary = useMemo(() => {
    if (!currentCounsellor) return null;
    return (
      computeEmployeePerformance(leads, followUps, [currentCounsellor], now)[0] ?? null
    );
  }, [leads, followUps, currentCounsellor, now]);

  const filteredMissedItems = useMemo(() => {
    const q = missedSearch.trim().toLowerCase();
    return overdueItems.filter((item) => {
      if (
        missedEmployeeFilter !== 'ALL' &&
        item.lead.assignedCounsellorId !== missedEmployeeFilter
      ) {
        return false;
      }
      if (missedStageFilter !== 'ALL' && item.lead.stage !== missedStageFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.lead.fullName.toLowerCase().includes(q) ||
        matchesPhoneSearch(item.lead.phone, q) ||
        item.employeeName.toLowerCase().includes(q)
      );
    });
  }, [overdueItems, missedSearch, missedEmployeeFilter, missedStageFilter]);

  const filteredTodayItems = useMemo(() => {
    return todaysFollowUpItems.filter((item) => {
      if (
        todayEmployeeFilter !== 'ALL' &&
        item.lead.assignedCounsellorId !== todayEmployeeFilter
      ) {
        return false;
      }
      if (todayStatusFilter !== 'ALL' && item.bucket !== todayStatusFilter) {
        return false;
      }
      return true;
    });
  }, [todaysFollowUpItems, todayEmployeeFilter, todayStatusFilter]);

  const executeConfirmLead = async (lead: Lead) => {
    try {
      const matchingExisting = findMatchingCustomerForLead(lead);
      const result = await convertLeadToCustomer(lead.id, {
        ...(matchingExisting ? { linkCustomerId: matchingExisting.id } : {}),
        force: true,
      });
      if (result) {
        setViewingLead(null);
        setNotice(
          result.customerCode === 'Created'
            ? `Lead "${lead.fullName}" converted to a Client.`
            : `Lead "${lead.fullName}" converted to Client ${result.customerCode}.`
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to convert lead.';
      setNotice(msg);
      throw err;
    }
  };

  if (!permissions.canView('leads')) return null;

  return (
    <div className="space-y-5">
      <NoticeBanner message={notice} onDismiss={() => setNotice(null)} />

      {/* Simulated In-App Alert & Notification Banner */}
      {!alertsDismissed && notifications.length > 0 && (
        <div
          role="alert"
          className={cn(
            'rounded-xl border px-4 py-3 text-xs space-y-2',
            escalatedNotifications.length > 0 && permissions.isAdmin
              ? 'border-rose-300 bg-rose-50/90 text-rose-900 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-100'
              : 'border-amber-300 bg-amber-50/90 text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-100'
          )}
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-start gap-2.5">
              <BellRing className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
              <div className="space-y-0.5">
                <p className="font-semibold">
                  {permissions.isAdmin && escalatedNotifications.length > 0
                    ? `High-Priority Alert: ${escalatedNotifications.length} lead(s) overdue for 2+ days without update (${notifications.length} total missed)`
                    : `${notifications.length} overdue follow-up(s) require immediate action`}
                </p>
                <p className="text-[11px] opacity-85">
                  In-app alert monitoring is active. External WhatsApp and email delivery are marked for future integration.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAlertsDismissed(true)}
              className="text-[11px] font-medium underline opacity-80 hover:opacity-100 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
          {permissions.isAdmin && escalatedNotifications.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {escalatedNotifications.slice(0, 4).map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    const found = leads.find((l) => l.id === n.leadId);
                    if (found) setViewingLead(found);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-medium text-rose-800 hover:bg-rose-100 dark:border-rose-800 dark:bg-slate-900 dark:text-rose-200 cursor-pointer"
                >
                  <AlertTriangle className="h-3 w-3 shrink-0 text-rose-600" />
                  <span>
                    {n.employeeName}: {n.leadName} ({n.overdueLabel})
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* EMPLOYEE VIEW: Personal Performance Summary + Today's Follow-ups + Overdue Follow-ups */}
      {!permissions.isAdmin && (
        <>
          {employeeSelfSummary && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <Card>
                <CardContent className="p-4">
                  <p className="text-xs text-slate-500 dark:text-slate-400">My Assigned Leads</p>
                  <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">
                    {employeeSelfSummary.totalAssignedLeads}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <p className="text-xs text-orange-600 dark:text-orange-400">
                    Today&apos;s Follow-ups
                  </p>
                  <p className="mt-1 text-2xl font-bold text-orange-700 dark:text-orange-300">
                    {employeeSelfSummary.todaysFollowUps}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <p className="text-xs text-rose-600 dark:text-rose-400">Overdue Leads</p>
                  <p className="mt-1 text-2xl font-bold text-rose-700 dark:text-rose-300">
                    {employeeSelfSummary.overdueLeads}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <p className="text-xs text-emerald-600 dark:text-emerald-400">
                    Completed Follow-ups
                  </p>
                  <p className="mt-1 text-2xl font-bold text-emerald-700 dark:text-emerald-300">
                    {employeeSelfSummary.completedFollowUps}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Conversion Rate</p>
                  <p className="mt-1 text-2xl font-bold text-blue-700 dark:text-blue-400">
                    {employeeSelfSummary.conversionPercentage}%
                  </p>
                </CardContent>
              </Card>
            </div>
          )}

          {/* Employee Today's Follow-ups (Prioritized) */}
          <Card className="border-t-4 border-t-orange-500">
            <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-orange-500" />
                  Today&apos;s Follow-ups ({todaysFollowUpItems.length})
                </CardTitle>
                <CardDescription>
                  Sorted by urgency &amp; scheduled time — Red: Overdue, Orange: Due Today, Green: Completed Today
                </CardDescription>
              </div>
              <Button asChild variant="outline" size="sm">
                <Link href="/leads">Open Leads Pipeline</Link>
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              {todaysFollowUpItems.length === 0 ? (
                <div className="px-5 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  No overdue, pending today, or completed follow-ups for today yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Lead Name</TableHead>
                        <TableHead>Phone Number</TableHead>
                        <TableHead>Current Stage</TableHead>
                        <TableHead>Follow-up Date</TableHead>
                        <TableHead>Time</TableHead>
                        <TableHead>Last Remark</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {todaysFollowUpItems.map((item) => {
                        const rowTone =
                          item.bucket === 'overdue'
                            ? 'bg-rose-50/60 dark:bg-rose-950/20'
                            : item.bucket === 'due_today'
                              ? 'bg-orange-50/50 dark:bg-orange-950/15'
                              : 'bg-emerald-50/40 dark:bg-emerald-950/15';
                        return (
                          <TableRow key={item.lead.id} className={rowTone}>
                            <TableCell className="font-medium text-slate-900 dark:text-slate-100">
                              {item.lead.fullName}
                            </TableCell>
                            <TableCell className="whitespace-nowrap">
                              <span className="inline-flex items-center gap-1 text-xs">
                                <Phone className="h-3 w-3 text-slate-400" />
                                {formatPhoneForDisplay(item.lead.phone)}
                              </span>
                            </TableCell>
                            <TableCell>
                              <StatusBadge status={item.lead.stage} />
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-xs">
                              {item.scheduledDate ? formatDate(item.scheduledDate) : 'Today'}
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-xs font-medium">
                              {item.scheduledTime || '—'}
                            </TableCell>
                            <TableCell className="max-w-[220px]">
                              <p className="truncate text-xs text-slate-600 dark:text-slate-300">
                                {item.lastRemark}
                              </p>
                            </TableCell>
                            <TableCell>
                              {item.bucket === 'overdue' ? (
                                <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-100 px-2.5 py-0.5 text-[11px] font-semibold text-rose-800 whitespace-nowrap dark:border-rose-800 dark:bg-rose-950 dark:text-rose-200">
                                  {item.overdueLabel}
                                </span>
                              ) : item.bucket === 'due_today' ? (
                                <span className="inline-flex items-center gap-1 rounded-full border border-orange-200 bg-orange-100 px-2.5 py-0.5 text-[11px] font-semibold text-orange-800 whitespace-nowrap dark:border-orange-800 dark:bg-orange-950 dark:text-orange-200">
                                  Due Today
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 whitespace-nowrap dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
                                  <CheckCircle2 className="h-3 w-3" />
                                  Completed
                                </span>
                              )}
                            </TableCell>
                            <TableCell className="text-right whitespace-nowrap space-x-1.5">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 text-xs"
                                onClick={() => setViewingLead(item.lead)}
                              >
                                Open Lead
                              </Button>
                              {permissions.canEdit('leads') && (
                                <Button
                                  type="button"
                                  size="sm"
                                  className="h-7 px-2 text-xs"
                                  onClick={() =>
                                    setFollowUpTarget({
                                      lead: item.lead,
                                      followUp: item.activeFollowUp ?? null,
                                    })
                                  }
                                >
                                  Update Follow-up
                                </Button>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Employee Overdue Follow-ups */}
          {overdueItems.length > 0 && (
            <Card className="border-rose-300 border-t-4 border-t-rose-600 dark:border-rose-900">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-rose-700 dark:text-rose-400">
                  <AlertCircle className="h-4 w-4" />
                  Overdue Follow-ups ({overdueItems.length})
                </CardTitle>
                <CardDescription>
                  Scheduled follow-up date and time have passed without a completed activity
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Lead Name</TableHead>
                        <TableHead>Phone Number</TableHead>
                        <TableHead>Missed Date &amp; Time</TableHead>
                        <TableHead>Overdue Duration</TableHead>
                        <TableHead>Current Stage</TableHead>
                        <TableHead className="text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {overdueItems.map((item) => (
                        <TableRow key={item.lead.id} className="bg-rose-50/50 dark:bg-rose-950/20">
                          <TableCell className="font-semibold text-rose-900 dark:text-rose-100">
                            {item.lead.fullName}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            {formatPhoneForDisplay(item.lead.phone)}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs text-rose-700 dark:text-rose-300">
                            {formatDate(item.scheduledDate)}{' '}
                            {item.scheduledTime ? `at ${item.scheduledTime}` : ''}
                          </TableCell>
                          <TableCell>
                            <span className="inline-flex rounded-full border border-rose-300 bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-800 whitespace-nowrap dark:border-rose-800 dark:bg-rose-950 dark:text-rose-200">
                              {item.overdueLabel}
                            </span>
                          </TableCell>
                          <TableCell>
                            <StatusBadge status={item.lead.stage} />
                          </TableCell>
                          <TableCell className="text-right whitespace-nowrap space-x-1.5">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-xs"
                              onClick={() => setViewingLead(item.lead)}
                            >
                              Open Lead
                            </Button>
                            {permissions.canEdit('leads') && (
                              <Button
                                type="button"
                                size="sm"
                                className="h-7 px-2 text-xs bg-rose-600 hover:bg-rose-700"
                                onClick={() =>
                                  setFollowUpTarget({
                                    lead: item.lead,
                                    followUp: item.activeFollowUp ?? null,
                                  })
                                }
                              >
                                Update Now
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          )}
        </>
      )}

      {/* ADMIN VIEW: 1. MISSED FOLLOW-UPS, 2. Today's Follow-ups, 3. Leads Without Updates (3+ Days) */}
      {permissions.isAdmin && (
        <>
          <Card className="border-rose-300 border-t-4 border-t-rose-600 dark:border-rose-900">
            <CardHeader className="space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2 text-rose-700 dark:text-rose-400">
                    <AlertCircle className="h-5 w-5" />
                    MISSED FOLLOW-UPS ({overdueItems.length})
                  </CardTitle>
                  <CardDescription>
                    All overdue leads across employees whose scheduled follow-up date and time have passed
                  </CardDescription>
                </div>
                <Button asChild size="sm" variant="outline">
                  <Link href="/leads">Manage All Leads</Link>
                </Button>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <Input
                    value={missedSearch}
                    onChange={(e) => setMissedSearch(e.target.value)}
                    placeholder="Search missed lead, phone, or employee..."
                    className="h-8 pl-8 text-xs"
                  />
                </div>
                <Select value={missedEmployeeFilter} onValueChange={setMissedEmployeeFilter}>
                  <SelectTrigger className="h-8 w-[180px] text-xs">
                    <SelectValue placeholder="All Employees" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Employees</SelectItem>
                    {counsellors.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={missedStageFilter} onValueChange={setMissedStageFilter}>
                  <SelectTrigger className="h-8 w-[160px] text-xs">
                    <SelectValue placeholder="All Stages" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Stages</SelectItem>
                    {LEAD_STAGES.filter((s) => s.id !== 'Converted' && s.id !== 'Lost').map(
                      (s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.title}
                        </SelectItem>
                      )
                    )}
                  </SelectContent>
                </Select>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {filteredMissedItems.length === 0 ? (
                <div className="px-5 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  {overdueItems.length === 0
                    ? 'Great work — no missed follow-ups right now.'
                    : 'No missed follow-ups match the selected filter.'}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Lead Name</TableHead>
                        <TableHead>Phone Number</TableHead>
                        <TableHead>Employee Name</TableHead>
                        <TableHead>Missed Date</TableHead>
                        <TableHead>Time</TableHead>
                        <TableHead>Late By</TableHead>
                        <TableHead>Current Stage</TableHead>
                        <TableHead>Last Activity</TableHead>
                        <TableHead className="text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredMissedItems.map((item) => (
                        <TableRow key={item.lead.id} className="bg-rose-50/40 dark:bg-rose-950/15">
                          <TableCell className="font-semibold text-slate-900 dark:text-slate-100">
                            {item.lead.fullName}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs">
                            {formatPhoneForDisplay(item.lead.phone)}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs font-medium">
                            {item.employeeName}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs text-rose-700 dark:text-rose-300">
                            {formatDate(item.scheduledDate)}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs text-rose-700 dark:text-rose-300">
                            {item.scheduledTime || '18:00'}
                          </TableCell>
                          <TableCell>
                            <span className="inline-flex rounded-full border border-rose-300 bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-800 whitespace-nowrap dark:border-rose-800 dark:bg-rose-950 dark:text-rose-200">
                              {item.overdueLabel}
                            </span>
                          </TableCell>
                          <TableCell>
                            <StatusBadge status={item.lead.stage} />
                          </TableCell>
                          <TableCell className="max-w-[200px]">
                            <p className="truncate text-xs text-slate-600 dark:text-slate-300">
                              {item.lastRemark}
                            </p>
                          </TableCell>
                          <TableCell className="text-right whitespace-nowrap">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 px-2.5 text-xs"
                              onClick={() => setViewingLead(item.lead)}
                            >
                              <Eye className="h-3.5 w-3.5" />
                              View Lead
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>

          <div className="grid gap-5 xl:grid-cols-2">
            {/* Admin Today's Follow-ups */}
            <Card className="border-t-4 border-t-orange-500">
              <CardHeader className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <Clock className="h-4 w-4 text-orange-500" />
                      Today&apos;s Follow-ups ({filteredTodayItems.length})
                    </CardTitle>
                    <CardDescription>Team schedule: Overdue, Due Today, Completed</CardDescription>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Select value={todayEmployeeFilter} onValueChange={setTodayEmployeeFilter}>
                    <SelectTrigger className="h-8 w-[170px] text-xs">
                      <SelectValue placeholder="All Employees" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All Employees</SelectItem>
                      {counsellors.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select
                    value={todayStatusFilter}
                    onValueChange={(v) =>
                      setTodayStatusFilter(v as typeof todayStatusFilter)
                    }
                  >
                    <SelectTrigger className="h-8 w-[155px] text-xs">
                      <SelectValue placeholder="All Statuses" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All Statuses</SelectItem>
                      <SelectItem value="overdue">Overdue (Red)</SelectItem>
                      <SelectItem value="due_today">Due Today (Orange)</SelectItem>
                      <SelectItem value="completed_today">Completed (Green)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                {filteredTodayItems.length === 0 ? (
                  <div className="px-5 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    No follow-ups scheduled or completed today for this filter.
                  </div>
                ) : (
                  <div className="max-h-96 overflow-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Lead</TableHead>
                          <TableHead>Employee</TableHead>
                          <TableHead>Schedule</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead className="text-right">Action</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filteredTodayItems.map((item) => (
                          <TableRow key={item.lead.id}>
                            <TableCell>
                              <p className="font-medium text-xs text-slate-900 dark:text-slate-100">
                                {item.lead.fullName}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {formatPhoneForDisplay(item.lead.phone)}
                              </p>
                            </TableCell>
                            <TableCell className="text-xs whitespace-nowrap">
                              {item.employeeName}
                            </TableCell>
                            <TableCell className="text-xs whitespace-nowrap">
                              {formatDate(item.scheduledDate)} {item.scheduledTime || ''}
                            </TableCell>
                            <TableCell>
                              {item.bucket === 'overdue' ? (
                                <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-800 whitespace-nowrap dark:bg-rose-950 dark:text-rose-200">
                                  Overdue
                                </span>
                              ) : item.bucket === 'due_today' ? (
                                <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[11px] font-semibold text-orange-800 whitespace-nowrap dark:bg-orange-950 dark:text-orange-200">
                                  Due Today
                                </span>
                              ) : (
                                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 whitespace-nowrap dark:bg-emerald-950 dark:text-emerald-200">
                                  Completed
                                </span>
                              )}
                            </TableCell>
                            <TableCell className="text-right">
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="h-7 px-2 text-xs"
                                onClick={() => setViewingLead(item.lead)}
                              >
                                View
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Admin: Leads Without Updates (3+ Days) */}
            <Card className="border-t-4 border-t-amber-500">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <UserCheck className="h-4 w-4 text-amber-600" />
                      Leads Without Updates ({staleLeads.length})
                    </CardTitle>
                    <CardDescription>
                      Active leads with no follow-up update for 3+ days (longest inactive first)
                    </CardDescription>
                  </div>
                  <Button asChild size="sm" variant="ghost">
                    <Link href="/reports">Full Report</Link>
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                {staleLeads.length === 0 ? (
                  <div className="px-5 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    All active leads have been updated within the last 3 days.
                  </div>
                ) : (
                  <div className="max-h-96 overflow-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Lead Name</TableHead>
                          <TableHead>Employee</TableHead>
                          <TableHead>Last Updated</TableHead>
                          <TableHead>Inactive</TableHead>
                          <TableHead>Stage</TableHead>
                          <TableHead className="text-right">Action</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {staleLeads.map((item) => (
                          <TableRow key={item.lead.id}>
                            <TableCell>
                              <p className="font-medium text-xs text-slate-900 dark:text-slate-100">
                                {item.lead.fullName}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {formatPhoneForDisplay(item.lead.phone)}
                              </p>
                            </TableCell>
                            <TableCell className="text-xs whitespace-nowrap">
                              {item.employeeName}
                            </TableCell>
                            <TableCell className="text-xs whitespace-nowrap">
                              {formatDate(item.lastUpdatedDate)}
                            </TableCell>
                            <TableCell>
                              <span className="inline-flex rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 whitespace-nowrap dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                                {item.daysSinceLastUpdate} days
                              </span>
                            </TableCell>
                            <TableCell>
                              <StatusBadge status={item.lead.stage} />
                            </TableCell>
                            <TableCell className="text-right">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 text-xs"
                                onClick={() => setViewingLead(item.lead)}
                              >
                                View Lead
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}

      {/* Interactive Modals triggered directly from Dashboard rows */}
      <LeadDetailDialog
        lead={viewingLead}
        open={Boolean(viewingLead)}
        onOpenChange={(open) => {
          if (!open) setViewingLead(null);
        }}
        onEdit={(lead) => {
          setEditingLead(lead);
          setFormOpen(true);
        }}
        onAddFollowUp={(lead) => setFollowUpTarget({ lead, followUp: null })}
        onEditFollowUp={(lead, fu) => setFollowUpTarget({ lead, followUp: fu })}
        onRequestWon={(lead) => setConfirmingLead(lead)}
        onRequestLost={(lead) => setLostLead(lead)}
        onRequestReassign={(lead) => setReassignLead(lead)}
        onNotice={(msg) => setNotice(msg)}
      />

      <LeadFollowUpDialog
        lead={followUpTarget?.lead ?? null}
        followUp={followUpTarget?.followUp ?? null}
        open={Boolean(followUpTarget)}
        onOpenChange={(open) => {
          if (!open) setFollowUpTarget(null);
        }}
        onSaved={(msg) => setNotice(msg)}
      />

      <LeadFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        lead={editingLead}
        onSaved={(msg) => setNotice(msg)}
        onOpenExistingLead={(existingLead) => setViewingLead(existingLead)}
      />

      <LeadReassignDialog
        lead={reassignLead}
        open={Boolean(reassignLead)}
        onOpenChange={(open) => {
          if (!open) setReassignLead(null);
        }}
        onReassigned={(msg) => setNotice(msg)}
      />

      <LostReasonDialog
        lead={lostLead}
        open={Boolean(lostLead)}
        onOpenChange={(open) => {
          if (!open) setLostLead(null);
        }}
        onMarkedLost={(msg) => setNotice(msg)}
      />

      <ConfirmDialog
        open={Boolean(confirmingLead)}
        onOpenChange={(open) => {
          if (!open) setConfirmingLead(null);
        }}
        variant="default"
        title="Convert Lead to Client"
        description={
          confirmingLead
            ? `Mark "${confirmingLead.fullName}" as Converted and create their Client record automatically?`
            : ''
        }
        confirmLabel="Mark Converted"
        onConfirm={async () => {
          if (!confirmingLead) return;
          await executeConfirmLead(confirmingLead);
        }}
      />
    </div>
  );
}
