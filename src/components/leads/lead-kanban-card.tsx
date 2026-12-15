'use client';

import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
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
import { ALLOWED_STAGE_TRANSITIONS } from '@/lib/constants';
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
  onDelete,
}: LeadKanbanCardProps) {
  const { getCounsellorName, permissions, session } = useCRM();
  const isClient = useIsClient();
  const todayISO = isClient ? new Date().toISOString().slice(0, 10) : '';

  const allowedNext = ALLOWED_STAGE_TRANSITIONS[lead.stage];
  const isFinalStage = allowedNext.length === 0;
  const canMoveLead =
    !isFinalStage &&
    permissions.canEdit('leads') &&
    canAccessLead(lead, session, permissions);
  const nextFollowUpDate = latestOpenFollowUp?.followUpDate ?? lead.nextFollowUpAt;
  const isFollowUpOverdue =
    Boolean(nextFollowUpDate) && Boolean(todayISO) && nextFollowUpDate! < todayISO;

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
                {allowedNext.includes('New') && (
                  <DropdownMenuItem onClick={() => onMoveStage(lead, 'New')}>
                    <ArrowLeft className="h-4 w-4 text-blue-600" />
                    <span>Move to New Leads</span>
                  </DropdownMenuItem>
                )}
                {allowedNext.includes('Follow-up') && (
                  <DropdownMenuItem onClick={() => onMoveStage(lead, 'Follow-up')}>
                    {lead.stage === 'Negotiation' ? (
                      <ArrowLeft className="h-4 w-4 text-amber-600" />
                    ) : (
                      <ArrowRight className="h-4 w-4 text-amber-600" />
                    )}
                    <span>Move to Follow-ups</span>
                  </DropdownMenuItem>
                )}
                {allowedNext.includes('Negotiation') && (
                  <DropdownMenuItem onClick={() => onMoveStage(lead, 'Negotiation')}>
                    <ArrowRight className="h-4 w-4 text-indigo-600" />
                    <span>Move to Negotiation</span>
                  </DropdownMenuItem>
                )}
                {allowedNext.includes('Won') && (
                  <DropdownMenuItem onClick={() => onRequestWon(lead)}>
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    <span className="text-emerald-700 font-medium">Confirm Lead</span>
                  </DropdownMenuItem>
                )}
                {allowedNext.includes('Lost') && (
                  <DropdownMenuItem onClick={() => onRequestLost(lead)}>
                    <XCircle className="h-4 w-4 text-rose-600" />
                    <span className="text-rose-700 font-medium">Reject Lead</span>
                  </DropdownMenuItem>
                )}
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
          <span className="truncate">{lead.phone}</span>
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

      {/* Column-specific subtle details */}
      {lead.stage === 'Follow-up' && (
        <div className="mt-2 space-y-1 text-[11px] text-slate-600 dark:text-slate-400">
          {lead.lastContactDate && (
            <p className="text-slate-500 dark:text-slate-400">
              Last contact: {formatDate(lead.lastContactDate)}
            </p>
          )}
          {latestOpenFollowUp?.notes && (
            <p className="line-clamp-2 text-slate-600 dark:text-slate-300 italic">
              {latestOpenFollowUp.notes}
            </p>
          )}
        </div>
      )}

      {lead.stage === 'Lost' && lead.lostReason && (
        <div className="mt-2 rounded-md bg-rose-50 px-2 py-1 text-[11px] font-medium text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 truncate">
          Rejected: {lead.lostReason}
        </div>
      )}

      {/* Next Follow-up Date (if applicable) */}
      {nextFollowUpDate && lead.stage !== 'Won' && lead.stage !== 'Lost' && (
        <div
          className={cn(
            'mt-2 flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium',
            isFollowUpOverdue
              ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
              : 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
          )}
        >
          <CalendarClock className="h-3 w-3 shrink-0" />
          <span>
            {isFollowUpOverdue ? 'Overdue: ' : 'Next follow-up: '}
            {formatDate(nextFollowUpDate)}
          </span>
        </div>
      )}

      {/* Footer: Counsellor + Current Status */}
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800 pt-2.5">
        <span className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-400 truncate">
          <UserCheck className="h-3 w-3 text-slate-400 shrink-0" />
          <span className="truncate">{getCounsellorName(lead.assignedCounsellorId)}</span>
        </span>
        <StatusBadge status={lead.status} className="text-[11px] px-2 py-0" />
      </div>
    </div>
  );
}
