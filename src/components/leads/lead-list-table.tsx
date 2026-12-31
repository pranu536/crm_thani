'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  ChevronLeft,
  ChevronRight,
  Edit,
  Eye,
  PhoneCall,
  Trash2,
} from 'lucide-react';
import type { Lead } from '@/types';
import {
  formatTime24To12Hour,
  type LeadFollowUpTrackingItem,
} from '@/lib/followup-analytics';
import { canAccessLead } from '@/lib/rbac';
import { cn } from '@/lib/utils';
import { formatPhoneForDisplay } from '@/lib/phone';
import { useCRM } from '@/context/crm-context';
import { StatusBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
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

function formatDayMonthYear(value?: string): string {
  if (!value) return '—';
  const trimmed = value.trim();
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  const parsed = dateOnlyMatch
    ? new Date(Number(dateOnlyMatch[1]), Number(dateOnlyMatch[2]) - 1, Number(dateOnlyMatch[3]))
    : new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return trimmed;
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
}

function formatCreatedDateTime(createdDate?: string, createdAt?: string): {
  dateLabel: string;
  timeLabel: string;
} {
  if (createdAt && createdAt.includes('T')) {
    const parsed = new Date(createdAt);
    if (!Number.isNaN(parsed.getTime())) {
      const dateLabel = new Intl.DateTimeFormat('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }).format(parsed);
      const timeLabel = new Intl.DateTimeFormat('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      })
        .format(parsed)
        .toUpperCase();
      return { dateLabel, timeLabel };
    }
  }
  return {
    dateLabel: formatDayMonthYear(createdDate),
    timeLabel: '',
  };
}

interface LeadListTableProps {
  leads: Lead[];
  trackingByLeadId: Map<string, LeadFollowUpTrackingItem>;
  completedLeadIds?: Set<string>;
  filterResetKey?: string;
  onView: (lead: Lead) => void;
  onEdit: (lead: Lead) => void;
  onAddFollowUp: (lead: Lead) => void;
  onRequestReassign: (lead: Lead) => void;
  onDelete: (lead: Lead) => void;
}

export function LeadListTable({
  leads,
  trackingByLeadId,
  filterResetKey,
  onView,
  onEdit,
  onAddFollowUp,
  onRequestReassign,
  onDelete,
}: LeadListTableProps) {
  const { customers, permissions, session, getCounsellorName } = useCRM();
  const linkedClientLeadIds = useMemo(
    () =>
      new Set(
        customers
          .map((c) => c.sourceLeadId)
          .filter((id): id is string => Boolean(id))
      ),
    [customers]
  );
  const activeFilterKey = filterResetKey ?? '';
  const [pageState, setPageState] = useState<{ key: string; page: number }>({
    key: activeFilterKey,
    page: 1,
  });
  const [pageSize, setPageSize] = useState(15);
  const page = pageState.key === activeFilterKey ? pageState.page : 1;
  const setPage = (updater: number | ((prev: number) => number)) => {
    setPageState((prev) => {
      const basePage = prev.key === activeFilterKey ? prev.page : 1;
      const nextPage = typeof updater === 'function' ? updater(basePage) : updater;
      return { key: activeFilterKey, page: nextPage };
    });
  };

  const sortedLeads = useMemo(() => {
    return [...leads].sort((a, b) =>
      (b.createdAt ?? b.createdDate).localeCompare(a.createdAt ?? a.createdDate)
    );
  }, [leads]);

  const totalPages = Math.max(1, Math.ceil(sortedLeads.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const pagedLeads = sortedLeads.slice(startIdx, startIdx + pageSize);

  return (
    <Card className="overflow-hidden">
      <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Lead Name</TableHead>
              <TableHead className="whitespace-nowrap">Phone / Lead Source</TableHead>
              <TableHead className="whitespace-nowrap">Assigned Employee</TableHead>
              <TableHead className="whitespace-nowrap">Lead Stage</TableHead>
              <TableHead className="whitespace-nowrap">Next Follow-up</TableHead>
              <TableHead className="whitespace-nowrap">Follow-up Status</TableHead>
              <TableHead className="whitespace-nowrap">Created Date</TableHead>
              <TableHead className="min-w-[205px] pl-3 pr-4 text-right whitespace-nowrap">
                Actions
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pagedLeads.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="h-28 text-center text-sm text-slate-500">
                  No leads match the selected search and filters.
                </TableCell>
              </TableRow>
            ) : (
              pagedLeads.map((lead) => {
                const track = trackingByLeadId.get(lead.id);
                const isOverdue = track?.bucket === 'overdue';
                const isDueToday = track?.bucket === 'due_today';
                const isCompletedToday = track?.bucket === 'completed_today';
                const canAccess = canAccessLead(lead, session, permissions);
                const canEditLead = permissions.canEdit('leads') && canAccess;
                const canDeleteLead = permissions.canDelete('leads') && canAccess;
                const isTerminal = lead.stage === 'Converted' || lead.stage === 'Lost';
                const nextDate = track?.scheduledDate || lead.nextFollowUpAt || '';
                const nextTime = track?.scheduledTime || lead.nextFollowUpTime || '';
                const nextTimeFormatted = nextTime ? formatTime24To12Hour(nextTime) : '';
                const createdFormatted = formatCreatedDateTime(
                  lead.createdDate,
                  lead.createdAt
                );

                const isGenuinelyConverted =
                  lead.stage === 'Converted' &&
                  (Boolean(lead.convertedCustomerId) || linkedClientLeadIds.has(lead.id));

                let statusBadgeNode: React.ReactNode;
                if (isGenuinelyConverted) {
                  statusBadgeNode = (
                    <span className="inline-flex items-center whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300">
                      Completed (Converted)
                    </span>
                  );
                } else if (lead.stage === 'Converted') {
                  statusBadgeNode = (
                    <span className="inline-flex items-center whitespace-nowrap rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-300">
                      No Client Linked
                    </span>
                  );
                } else if (lead.stage === 'Lost') {
                  statusBadgeNode = (
                    <span className="inline-flex items-center whitespace-nowrap rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      Closed (Lost)
                    </span>
                  );
                } else if (isOverdue) {
                  statusBadgeNode = (
                    <span className="inline-flex items-center whitespace-nowrap rounded-full border border-rose-300 bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-800 dark:border-rose-800 dark:bg-rose-950/70 dark:text-rose-200">
                      {track.overdueLabel || 'Overdue'}
                    </span>
                  );
                } else if (isDueToday) {
                  statusBadgeNode = (
                    <span className="inline-flex items-center whitespace-nowrap rounded-full border border-orange-300 bg-orange-100 px-2.5 py-0.5 text-xs font-semibold text-orange-800 dark:border-orange-800 dark:bg-orange-950/60 dark:text-orange-200">
                      Due Today
                    </span>
                  );
                } else if (isCompletedToday) {
                  statusBadgeNode = (
                    <span className="inline-flex items-center whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300">
                      Completed
                    </span>
                  );
                } else if (track?.bucket === 'upcoming') {
                  statusBadgeNode = (
                    <span className="inline-flex items-center whitespace-nowrap rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700 dark:border-blue-800/70 dark:bg-blue-950/40 dark:text-blue-300">
                      {track.activeFollowUp?.status === 'Pending' ? 'Pending' : 'Upcoming'}
                    </span>
                  );
                } else {
                  statusBadgeNode = (
                    <span className="inline-flex items-center whitespace-nowrap rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-300">
                      Unscheduled
                    </span>
                  );
                }

                return (
                  <TableRow
                    key={lead.id}
                    onClick={() => onView(lead)}
                    className={cn(
                      'cursor-pointer transition-colors',
                      isOverdue
                        ? 'bg-rose-50/75 hover:bg-rose-100/70 dark:bg-rose-950/25 dark:hover:bg-rose-950/40'
                        : isDueToday
                          ? 'bg-orange-50/45 hover:bg-orange-100/50 dark:bg-orange-950/15 dark:hover:bg-orange-950/30'
                          : isCompletedToday
                            ? 'bg-emerald-50/35 hover:bg-emerald-100/40 dark:bg-emerald-950/10 dark:hover:bg-emerald-950/25'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    )}
                  >
                    <TableCell>
                      <div className="min-w-[155px]">
                        <div className="flex items-center gap-1.5">
                          {isOverdue && (
                            <span
                              className="h-2 w-2 shrink-0 rounded-full bg-rose-600"
                              title={track?.overdueLabel}
                            />
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onView(lead);
                            }}
                            className="text-left font-semibold text-slate-900 hover:text-blue-600 hover:underline dark:text-slate-100 dark:hover:text-blue-400 cursor-pointer"
                          >
                            {lead.fullName}
                          </button>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {lead.interestedDestination} · {lead.interestedVisaType}
                        </p>
                      </div>
                    </TableCell>
                    <TableCell className="min-w-[140px]">
                      <div className="space-y-0.5">
                        <p className="whitespace-nowrap text-xs font-medium text-slate-800 dark:text-slate-100">
                          {formatPhoneForDisplay(lead.phone)}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {lead.source || '—'}
                          {lead.source === 'Referral' && lead.referralName
                            ? ` (${lead.referralName})`
                            : ''}
                          {lead.source === 'Partner Agency' && lead.partnerAgencyName
                            ? ` (${lead.partnerAgencyName})`
                            : ''}
                        </p>
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-slate-700 dark:text-slate-200">
                      {getCounsellorName(lead.assignedCounsellorId)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <StatusBadge status={lead.stage} />
                    </TableCell>
                    <TableCell className="min-w-[115px]">
                      {isTerminal ? (
                        <span className="text-xs text-slate-400">—</span>
                      ) : nextDate ? (
                        <div className="space-y-0.5">
                          <p className="whitespace-nowrap text-xs font-medium text-slate-800 dark:text-slate-100">
                            {formatDayMonthYear(nextDate)}
                          </p>
                          <p className="whitespace-nowrap text-[11px] text-slate-500 dark:text-slate-400">
                            {nextTimeFormatted || '—'}
                          </p>
                        </div>
                      ) : (
                        <span className="whitespace-nowrap text-xs text-slate-500 dark:text-slate-400">
                          Unscheduled
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">{statusBadgeNode}</TableCell>
                    <TableCell className="min-w-[115px]">
                      <div className="space-y-0.5">
                        <p className="whitespace-nowrap text-xs font-medium text-slate-700 dark:text-slate-200">
                          {createdFormatted.dateLabel}
                        </p>
                        {createdFormatted.timeLabel && (
                          <p className="whitespace-nowrap text-[11px] text-slate-500 dark:text-slate-400">
                            {createdFormatted.timeLabel}
                          </p>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="min-w-[205px] pl-3 pr-4 text-right whitespace-nowrap">
                      <div
                        className="flex items-center justify-end gap-1.5 whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 shrink-0"
                          title="View Lead Details"
                          aria-label={`View ${lead.fullName}`}
                          onClick={() => onView(lead)}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        {!isTerminal && canEditLead && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 shrink-0 px-2 text-[11px]"
                            onClick={() => onAddFollowUp(lead)}
                          >
                            <PhoneCall className="mr-1 h-3 w-3" />
                            Follow-up
                          </Button>
                        )}
                        {canEditLead && (
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 shrink-0"
                            title="Edit Lead"
                            aria-label={`Edit ${lead.fullName}`}
                            onClick={() => onEdit(lead)}
                          >
                            <Edit className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        {permissions.canAssignLeads && (
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 shrink-0"
                            title="Reassign Employee"
                            aria-label={`Reassign ${lead.fullName}`}
                            onClick={() => onRequestReassign(lead)}
                          >
                            <ArrowRightLeft className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        {canDeleteLead && (
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 shrink-0 text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-950/60"
                            title="Delete Lead"
                            aria-label={`Delete ${lead.fullName}`}
                            onClick={() => onDelete(lead)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>

      {/* Pagination Bar */}
      <div className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50/70 px-4 py-3 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300">
        <div className="flex items-center gap-3">
          <span>
            Showing{' '}
            <strong className="text-slate-900 dark:text-slate-100">
              {sortedLeads.length === 0 ? 0 : startIdx + 1}
            </strong>
            {' – '}
            <strong className="text-slate-900 dark:text-slate-100">
              {Math.min(startIdx + pageSize, sortedLeads.length)}
            </strong>{' '}
            of <strong className="text-slate-900 dark:text-slate-100">{sortedLeads.length}</strong>{' '}
            leads
          </span>
          <div className="flex items-center gap-1.5">
            <span>Rows:</span>
            <Select
              value={String(pageSize)}
              onValueChange={(val) => {
                setPageSize(Number(val));
                setPage(1);
              }}
            >
              <SelectTrigger className="h-7 w-[72px] text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="10">10</SelectItem>
                <SelectItem value="15">15</SelectItem>
                <SelectItem value="25">25</SelectItem>
                <SelectItem value="50">50</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 px-2.5 text-xs"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            <ChevronLeft className="mr-1 h-3.5 w-3.5" />
            Prev
          </Button>
          <span className="px-2 font-medium">
            Page {safePage} of {totalPages}
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 px-2.5 text-xs"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            Next
            <ChevronRight className="ml-1 h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </Card>
  );
}
