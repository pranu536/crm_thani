'use client';

import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowRightLeft,
  BellPlus,
  CalendarClock,
  CheckCircle2,
  Eye,
  Mail,
  MoreVertical,
  Pencil,
  Phone,
  Trash2,
  UserCheck,
  XCircle,
} from 'lucide-react';
import type { FollowUp, Lead, LeadStage } from '@/types';
import { ALLOWED_STAGE_TRANSITIONS, LEAD_STAGES } from '@/lib/constants';
import { formatOverdueDuration, parseFollowUpTimestamp, toLocalDateISO } from '@/lib/followup-analytics';
import { canAccessLead } from '@/lib/rbac';
import { useCRM } from '@/context/crm-context';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { StatusBadge } from '@/components/shared/status-badge';
import { cn, formatDate } from '@/lib/utils';
import { formatPhoneForDisplay } from '@/lib/phone';
import { useIsClient } from '@/lib/hooks';

interface LeadKanbanCardProps {
  lead: Lead;
  latestOpenFollowUp?: FollowUp;
  isBeingDragged?: boolean;
  onDragStartLead: (leadId: string) => void;
  onDragEndLead: () => void;
  onView: (lead: Lead) => void;
  onEdit: (lead: Lead) => void;
  onAddFollowUp: (lead: Lead) => void;
  onMoveStage: (lead: Lead, stage: LeadStage) => void;
  onRequestWon: (lead: Lead) => void;
  onRequestLost: (lead: Lead) => void;
  onRequestReassign?: (lead: Lead) => void;
  onDelete: (lead: Lead) => void;
}

export function LeadKanbanCard({
  lead,
  latestOpenFollowUp,
  isBeingDragged = false,
  onDragStartLead,
  onDragEndLead,
  onView,
  onEdit,
  onAddFollowUp,
  onMoveStage,
  onRequestWon,
  onRequestLost,
  onRequestReassign,
  onDelete,
}: LeadKanbanCardProps) {
  const { getCounsellorName, permissions, session } = useCRM();
  const isClient = useIsClient();
  const now = isClient ? new Date() : null;
  const todayISO = now ? toLocalDateISO(now) : '';

  const allowedNext = ALLOWED_STAGE_TRANSITIONS[lead.stage];
  const isFinalStage = allowedNext.length === 0;
  const canMoveLead =
    !isFinalStage &&
    permissions.canEdit('leads') &&
    canAccessLead(lead, session, permissions);
  const nextFollowUpDate = lead.nextFollowUpAt ?? latestOpenFollowUp?.followUpDate;
  const nextFollowUpTime = lead.nextFollowUpTime ?? latestOpenFollowUp?.followUpTime;
  const scheduledMs = parseFollowUpTimestamp(nextFollowUpDate, nextFollowUpTime);
  const overdueMinutes =
    !isFinalStage && now && scheduledMs !== null && scheduledMs < now.getTime()
      ? Math.max(1, Math.floor((now.getTime() - scheduledMs) / 60000))
      : 0;
  const isFollowUpOverdue = overdueMinutes > 0;
  const isDueToday = !isFinalStage && !isFollowUpOverdue && Boolean(todayISO) && nextFollowUpDate === todayISO;
  const currentStageIndex = LEAD_STAGES.findIndex((s) => s.id === lead.stage);

  return (
    <div
      draggable={canMoveLead}
      onDragStart={(e) => {
        if (!canMoveLead) {
          e.preventDefault();
          return;
        }
        e.dataTransfer.setData('application/x-crm-lead-id', lead.id);
        e.dataTransfer.setData('text/plain', lead.id);
        e.dataTransfer.effectAllowed = 'move';
        onDragStartLead(lead.id);
      }}
      onDragEnd={onDragEndLead}
      className={cn(
        'group rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all duration-150 hover:border-slate-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700',
        canMoveLead && 'cursor-grab active:cursor-grabbing hover:-translate-y-0.5',
        isBeingDragged && 'opacity-50 ring-2 ring-blue-400/60'
      )}
    >
      {/* Header: Name + 3-dot Action Menu */}
      <div className="flex items-start justify-between gap-2">
        <button
          type="button"
          onClick={() => onView(lead)}
          className="text-left text-sm font-semibold text-slate-900 hover:text-blue-600 dark:text-slate-100 dark:hover:text-blue-400 line-clamp-1 cursor-pointer"
        >
          {lead.fullName}
        </button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={`Actions for ${lead.fullName}`}
              className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer shrink-0"
            >
              <MoreVertical className="h-4 w-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuItem onClick={() => onView(lead)}>
              <Eye className="h-4 w-4 text-slate-500" />
              <span>View Details</span>
            </DropdownMenuItem>
            {permissions.canEdit('leads') && (
              <>
                <DropdownMenuItem onClick={() => onEdit(lead)}>
                  <Pencil className="h-4 w-4 text-slate-500" />
                  <span>Edit Lead</span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onAddFollowUp(lead)}>
                  <BellPlus className="h-4 w-4 text-amber-600" />
                  <span>Add Follow-up</span>
                </DropdownMenuItem>
              </>
            )}

            {canMoveLead && allowedNext.length > 0 && (
              <>
                <DropdownMenuSeparator />
                {LEAD_STAGES.filter(
                  (s) =>
                    s.id !== 'Converted' &&
                    s.id !== 'Lost' &&
                    allowedNext.includes(s.id)
                ).map((s) => {
                  const targetIdx = LEAD_STAGES.findIndex((st) => st.id === s.id);
                  const isBackward = targetIdx < currentStageIndex;
                  return (
                    <DropdownMenuItem key={s.id} onClick={() => onMoveStage(lead, s.id)}>
                      {isBackward ? (
                        <ArrowLeft className="h-4 w-4 text-slate-500" />
                      ) : (
                        <ArrowRight className="h-4 w-4 text-blue-600" />
                      )}
                      <span>Move to {s.title}</span>
                    </DropdownMenuItem>
                  );
                })}
                {allowedNext.includes('Converted') && (
                  <DropdownMenuItem onClick={() => onRequestWon(lead)}>
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    <span className="text-emerald-700 font-medium">Mark Converted</span>
                  </DropdownMenuItem>
                )}
                {allowedNext.includes('Lost') && (
                  <DropdownMenuItem onClick={() => onRequestLost(lead)}>
                    <XCircle className="h-4 w-4 text-rose-600" />
                    <span className="text-rose-700 font-medium">Mark Lost</span>
                  </DropdownMenuItem>
                )}
              </>
            )}

            {permissions.canAssignLeads && onRequestReassign && !isFinalStage && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => onRequestReassign(lead)}>
                  <ArrowRightLeft className="h-4 w-4 text-blue-600" />
                  <span>Reassign Employee</span>
                </DropdownMenuItem>
              </>
            )}

            {permissions.canDelete('leads') && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => onDelete(lead)}
                  className="text-rose-600 focus:text-rose-700"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>Delete Lead</span>
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Contact Info */}
      <div className="mt-2 space-y-1 text-xs text-slate-600 dark:text-slate-400">
        <p className="flex items-center gap-1.5 truncate">
          <Phone className="h-3 w-3 text-slate-400 shrink-0" />
          <span className="truncate">{formatPhoneForDisplay(lead.phone)}</span>
        </p>
        {lead.email && (
          <p className="flex items-center gap-1.5 truncate">
            <Mail className="h-3 w-3 text-slate-400 shrink-0" />
            <span className="truncate">{lead.email}</span>
          </p>
        )}
      </div>

      {/* Destination, Visa & Source */}
      <div className="mt-2.5 rounded-lg border border-slate-100 bg-slate-50/90 px-2.5 py-2 text-xs space-y-1 dark:border-slate-800 dark:bg-slate-800/60">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
            {lead.interestedDestination}
          </span>
          {lead.source && (
            <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-500 border border-slate-200/70 dark:bg-slate-900 dark:text-slate-400 dark:border-slate-700 shrink-0">
              {lead.source}
            </span>
          )}
        </div>
        <p className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
          {lead.serviceCategory ? `${lead.serviceCategory} · ` : ''}
          {lead.interestedVisaType}
        </p>
        {lead.source === 'Referral' && lead.referralName && (
          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            Referral: {lead.referralName}
          </p>
        )}
        {lead.source === 'Partner Agency' && lead.partnerAgencyName && (
          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            Agency: {lead.partnerAgencyName}
          </p>
        )}
      </div>

      {/* Latest remark summary */}
      {(lead.lastRemark || latestOpenFollowUp?.notes) && (
        <p className="mt-2 line-clamp-2 text-[11px] text-slate-600 dark:text-slate-300 italic">
          {lead.lastRemark || latestOpenFollowUp?.notes}
        </p>
      )}

      {lead.stage === 'Lost' && lead.lostReason && (
        <div className="mt-2 rounded-md bg-rose-50 px-2 py-1 text-[11px] font-medium text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 truncate">
          Lost: {lead.lostReason}
        </div>
      )}

      {/* Next Follow-up Date & Time (Red = Overdue, Orange = Due Today, Slate = Scheduled) */}
      {!isFinalStage && nextFollowUpDate ? (
        <div
          className={cn(
            'mt-2 flex items-center justify-between gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium',
            isFollowUpOverdue
              ? 'bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60'
              : isDueToday
                ? 'bg-orange-50 text-orange-800 border border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800/60'
                : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
          )}
        >
          <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
            <CalendarClock className="h-3 w-3 shrink-0" />
            <span className="truncate">
              {isFollowUpOverdue
                ? formatOverdueDuration(overdueMinutes)
                : isDueToday
                  ? `Today ${nextFollowUpTime ? `at ${nextFollowUpTime}` : ''}`
                  : `${formatDate(nextFollowUpDate)}${nextFollowUpTime ? ` · ${nextFollowUpTime}` : ''}`}
            </span>
          </span>
        </div>
      ) : !isFinalStage ? (
        <div className="mt-2 flex items-center gap-1.5 rounded-md border border-dashed border-amber-300 bg-amber-50/70 px-2 py-1 text-[11px] font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
          <CalendarClock className="h-3 w-3 shrink-0" />
          <span>Follow-up not scheduled</span>
        </div>
      ) : null}

      {/* Footer: Counsellor + Quick Update Follow-up CTA */}
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800 pt-2.5">
        <span className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-400 truncate">
          <UserCheck className="h-3 w-3 text-slate-400 shrink-0" />
          <span className="truncate">{getCounsellorName(lead.assignedCounsellorId)}</span>
        </span>
        {permissions.canEdit('leads') && !isFinalStage ? (
          <button
            type="button"
            onClick={() => onAddFollowUp(lead)}
            className="shrink-0 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300 cursor-pointer"
          >
            Log Activity
          </button>
        ) : (
          <StatusBadge status={lead.stage} className="text-[11px] px-2 py-0" />
        )}
      </div>
    </div>
  );
}
