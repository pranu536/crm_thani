'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  BellPlus,
  Calendar,
  CheckCircle2,
  Clock,
  Globe,
  Mail,
  Pencil,
  Phone,
  UserCheck,
  XCircle,
} from 'lucide-react';
import type { FollowUp, Lead, LeadStage } from '@/types';
import {
  ALLOWED_STAGE_TRANSITIONS,
  LEAD_STAGES,
  formatLeadStageLabel,
} from '@/lib/constants';
import { useCRM } from '@/context/crm-context';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { ServiceDetailsSummary } from '@/components/shared/service-specific-fields';
import { StatusBadge } from '@/components/shared/status-badge';
import { formatDate } from '@/lib/utils';
import { useIsClient } from '@/lib/hooks';

interface LeadDetailDialogProps {
  lead: Lead | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: (lead: Lead) => void;
  onAddFollowUp: (lead: Lead) => void;
  onEditFollowUp: (lead: Lead, followUp: FollowUp) => void;
  onRequestWon: (lead: Lead) => void;
  onRequestLost: (lead: Lead) => void;
  onNotice: (message: string) => void;
}

export function LeadDetailDialog({
  lead,
  open,
  onOpenChange,
  onEdit,
  onAddFollowUp,
  onEditFollowUp,
  onRequestWon,
  onRequestLost,
  onNotice,
}: LeadDetailDialogProps) {
  const {
    leads,
    customers,
    counsellors,
    activities,
    followUps,
    permissions,
    getCounsellorName,
    updateLead,
    moveLeadStage,
    completeFollowUp,
  } = useCRM();
  const isClient = useIsClient();

  const liveLead = useMemo(
    () => (lead ? leads.find((l) => l.id === lead.id) ?? lead : null),
    [lead, leads]
  );

  const activeCounsellors = useMemo(
    () => counsellors.filter((c) => c.status === 'Active'),
    [counsellors]
  );

  if (!liveLead) return null;

  const todayISO = isClient ? new Date().toISOString().slice(0, 10) : '';
  const leadActivities = activities.filter((a) => a.entityId === liveLead.id);
  const leadFollowUps = followUps
    .filter(
      (f) =>
        f.leadId === liveLead.id ||
        (f.subjectType === 'Lead' && f.subjectId === liveLead.id)
    )
    .sort((a, b) => a.followUpDate.localeCompare(b.followUpDate));

  const convertedCustomer = liveLead.convertedCustomerId
    ? customers.find((c) => c.id === liveLead.convertedCustomerId)
    : customers.find((c) => c.sourceLeadId === liveLead.id);

  const allowedNext = ALLOWED_STAGE_TRANSITIONS[liveLead.stage];
  const isFinalStage = allowedNext.length === 0;
  const availableStages = LEAD_STAGES.filter(
    (st) => st.id === liveLead.stage || allowedNext.includes(st.id)
  );

  const assignedCounsellor = liveLead.assignedCounsellorId
    ? counsellors.find((c) => c.id === liveLead.assignedCounsellorId)
    : undefined;

  const selectableCounsellors = (() => {
    if (!liveLead.assignedCounsellorId) return activeCounsellors;
    const assigned = counsellors.find((c) => c.id === liveLead.assignedCounsellorId);
    if (!assigned || assigned.status === 'Active') return activeCounsellors;
    return [assigned, ...activeCounsellors];
  })();

  const handleStageSelect = async (nextStage: LeadStage) => {
    if (nextStage === liveLead.stage) return;
    if (nextStage === 'Won') {
      onRequestWon(liveLead);
      return;
    }
    if (nextStage === 'Lost') {
      onRequestLost(liveLead);
      return;
    }
    await moveLeadStage(liveLead.id, nextStage);
    onNotice(`Moved "${liveLead.fullName}" to ${formatLeadStageLabel(nextStage)}.`);
  };

  const handleCounsellorChange = async (val: string) => {
    if (!permissions.canAssignLeads) return;
    const nextId = val === 'UNASSIGNED' ? '' : val;
    await updateLead(liveLead.id, { assignedCounsellorId: nextId });
    onNotice(
      `Assigned "${liveLead.fullName}" to ${getCounsellorName(nextId)}.`
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[780px]">
        <DialogHeader>
          <div className="flex flex-wrap items-start justify-between gap-2 pr-6">
            <div>
              <DialogTitle className="text-xl">{liveLead.fullName}</DialogTitle>
              <DialogDescription className="mt-1">
                {liveLead.interestedDestination} · {liveLead.interestedVisaType}
                {liveLead.source ? ` · Source: ${liveLead.source}` : ''}
                {liveLead.source === 'Referral' && liveLead.referralName
                  ? ` (${liveLead.referralName})`
                  : ''}
                {liveLead.source === 'Partner Agency' && liveLead.partnerAgencyName
                  ? ` (${liveLead.partnerAgencyName})`
                  : ''}
              </DialogDescription>
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge status={liveLead.stage} />
              <StatusBadge status={liveLead.status} />
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-5">
          {/* Confirm Conversion Info Banner */}
          {(liveLead.stage === 'Won' || convertedCustomer) && (
            <div className="flex flex-col gap-2 rounded-lg border border-emerald-200 bg-emerald-50/80 p-3.5 dark:border-emerald-800/70 dark:bg-emerald-950/50 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <div className="text-xs text-emerald-900 dark:text-emerald-200">
                  <p className="font-semibold">Confirmed &amp; Converted to Client</p>
                  <p className="text-emerald-800 dark:text-emerald-300">
                    {convertedCustomer
                      ? `Client ${convertedCustomer.customerCode} (${convertedCustomer.fullName})`
                      : 'Linked client record created'}
                    {liveLead.convertedAt ? ` · Confirmed on ${formatDate(liveLead.convertedAt)}` : ''}
                  </p>
                </div>
              </div>
              <Button asChild size="sm" variant="outline" className="h-7 text-xs">
                <Link href="/clients" onClick={() => onOpenChange(false)}>
                  View in Clients
                </Link>
              </Button>
            </div>
          )}

          {/* Rejection Reason Card */}
          {(liveLead.stage === 'Lost' || liveLead.lostReason) && (
            <div className="rounded-lg border border-rose-200 bg-rose-50/80 p-3.5 text-xs text-rose-900 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <XCircle className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                  Rejection Reason: {liveLead.lostReason ?? 'Not specified'}
                </span>
                {liveLead.lostAt && (
                  <span className="text-rose-700 dark:text-rose-300">
                    Rejected: {formatDate(liveLead.lostAt)}
                  </span>
                )}
              </div>
              {liveLead.lostReasonNotes && (
                <p className="text-rose-800 dark:text-rose-200 leading-relaxed">
                  {liveLead.lostReasonNotes}
                </p>
              )}
              <p className="text-rose-700 dark:text-rose-300">
                Employee: {getCounsellorName(liveLead.assignedCounsellorId)}
              </p>
            </div>
          )}

          {/* Personal & Contact Info + Pipeline & Assignment Controls */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-2.5 dark:border-slate-800 dark:bg-slate-800/40">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Personal &amp; Contact Information
              </h4>
              <div className="space-y-1.5 text-sm">
                <p className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                  <Mail className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  <span className="truncate">{liveLead.email || '—'}</span>
                </p>
                <p className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                  <Phone className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  <span>{liveLead.phone}</span>
                </p>
                <p className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                  <Globe className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  <span>
                    {liveLead.currentCity ? `City: ${liveLead.currentCity} → ` : ''}
                    {liveLead.interestedDestination} ({liveLead.interestedVisaType})
                  </span>
                </p>
                {liveLead.source === 'Referral' && liveLead.referralName && (
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    <span className="font-medium text-slate-500 dark:text-slate-400">
                      Referral Person:
                    </span>{' '}
                    {liveLead.referralName}
                  </p>
                )}
                {liveLead.source === 'Partner Agency' && liveLead.partnerAgencyName && (
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    <span className="font-medium text-slate-500 dark:text-slate-400">
                      Partner Agency:
                    </span>{' '}
                    {liveLead.partnerAgencyName}
                  </p>
                )}
                <p className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 pt-1">
                  <Calendar className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  <span>
                    Created {formatDate(liveLead.createdDate)}
                    {liveLead.lastContactDate
                      ? ` · Last Contact ${formatDate(liveLead.lastContactDate)}`
                      : ''}
                  </span>
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-3 dark:border-slate-800 dark:bg-slate-800/40">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Pipeline Stage &amp; Assignment
              </h4>
              <div className="space-y-2.5">
                <div className="space-y-1">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Current Pipeline Stage
                  </span>
                  <Select
                    value={liveLead.stage}
                    onValueChange={(val) => handleStageSelect(val as LeadStage)}
                    disabled={isFinalStage || !permissions.canEdit('leads')}
                  >
                    <SelectTrigger className="h-8 bg-white dark:bg-slate-900 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {availableStages.map((st) => (
                        <SelectItem key={st.id} value={st.id}>
                          {st.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <span className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                    <UserCheck className="h-3.5 w-3.5 text-slate-400" />
                    Assigned Employee
                  </span>
                  {permissions.canAssignLeads ? (
                    <Select
                      value={liveLead.assignedCounsellorId || 'UNASSIGNED'}
                      onValueChange={handleCounsellorChange}
                    >
                      <SelectTrigger className="h-8 bg-white dark:bg-slate-900 text-xs">
                        <SelectValue placeholder="Unassigned" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="UNASSIGNED">Unassigned</SelectItem>
                        {selectableCounsellors.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.name}
                            {c.status !== 'Active' ? ` (${c.status})` : ''}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <div className="flex h-8 items-center rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                      {getCounsellorName(liveLead.assignedCounsellorId)}
                    </div>
                  )}
                  {assignedCounsellor && (
                    <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {assignedCounsellor.specialization} · {assignedCounsellor.email}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>

          <ServiceDetailsSummary
            age={liveLead.age}
            experienceLevel={liveLead.experienceLevel}
            highestQualification={liveLead.highestQualification}
            serviceCategory={liveLead.serviceCategory}
            serviceSubcategory={liveLead.serviceSubcategory}
            serviceDetails={liveLead.serviceDetails}
          />

          {/* Negotiation & General Notes */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Negotiation Notes
              </h4>
              <p className="rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300 leading-relaxed min-h-[70px]">
                {liveLead.negotiationNotes || 'No negotiation notes recorded yet.'}
              </p>
            </div>
            <div className="space-y-1.5">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Enquiry Notes
              </h4>
              <p className="rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300 leading-relaxed min-h-[70px]">
                {liveLead.notes || 'No enquiry notes recorded yet.'}
              </p>
            </div>
          </div>

          <Separator />

          {/* Follow-up History & Activity Timeline */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Follow-up History ({leadFollowUps.length})
                </h4>
                {permissions.canEdit('leads') && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 text-xs"
                    onClick={() => onAddFollowUp(liveLead)}
                  >
                    <BellPlus className="h-3.5 w-3.5" />
                    Add Follow-up
                  </Button>
                )}
              </div>
              <div className="max-h-60 space-y-2 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                {leadFollowUps.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No follow-ups scheduled for this lead.
                  </p>
                ) : (
                  leadFollowUps.map((fu) => {
                    const isOverdue =
                      fu.status !== 'Completed' &&
                      Boolean(todayISO) &&
                      fu.followUpDate < todayISO;
                    const displayStatus =
                      fu.status === 'Completed'
                        ? 'Completed'
                        : isOverdue || fu.status === 'Overdue'
                          ? 'Overdue'
                          : 'Pending';

                    return (
                      <div
                        key={fu.id}
                        className="rounded-md bg-slate-50 p-2.5 space-y-1.5 border border-slate-100 dark:border-slate-800 dark:bg-slate-800/50"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-800 dark:text-slate-200">
                            {displayStatus === 'Overdue' ? (
                              <AlertCircle className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
                            ) : (
                              <Clock className="h-3.5 w-3.5 text-slate-400" />
                            )}
                            {fu.type} · {formatDate(fu.followUpDate)}
                            {fu.followUpTime ? ` (${fu.followUpTime})` : ''}
                          </span>
                          <StatusBadge status={displayStatus} />
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400">{fu.notes}</p>
                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <span className="text-[11px] text-slate-400">
                            {fu.assignedCounsellorName}
                          </span>
                          <div className="flex items-center gap-1">
                            {fu.status !== 'Completed' && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-6 px-2 text-[11px] text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                                onClick={async () => {
                                  await completeFollowUp(fu.id);
                                  onNotice(`Completed follow-up for "${liveLead.fullName}".`);
                                }}
                              >
                                Complete
                              </Button>
                            )}
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-6 px-2 text-[11px]"
                              onClick={() => onEditFollowUp(liveLead, fu)}
                            >
                              Edit
                            </Button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Activity Timeline ({leadActivities.length})
              </h4>
              <div className="max-h-60 space-y-2.5 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                {leadActivities.length === 0 ? (
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Lead created on {formatDate(liveLead.createdDate)} via {liveLead.source}.
                  </div>
                ) : (
                  leadActivities.map((act) => (
                    <div key={act.id} className="space-y-0.5 border-l-2 border-blue-500 pl-2.5">
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        {act.title}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        {act.description}
                      </p>
                      <p className="text-[11px] text-slate-400 dark:text-slate-500">
                        {act.actor} · {act.timestamp}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {liveLead.assignmentHistory && liveLead.assignmentHistory.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Assignment History ({liveLead.assignmentHistory.length})
              </h4>
              <div className="max-h-40 space-y-2 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                {liveLead.assignmentHistory.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300 border-b border-slate-100 last:border-0 pb-1.5 last:pb-0 dark:border-slate-800"
                  >
                    <span>
                      <strong>{entry.previousCounsellorName}</strong> →{' '}
                      <strong>{entry.newCounsellorName}</strong>
                      {entry.note ? ` · ${entry.note}` : ''}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {entry.assignedBy} · {formatDate(entry.timestamp)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="flex-wrap gap-2 pt-3">
          {permissions.canEdit('leads') && allowedNext.includes('Lost') && (
            <Button
              type="button"
              variant="outline"
              className="text-rose-700 border-rose-200 hover:bg-rose-50"
              onClick={() => onRequestLost(liveLead)}
            >
              <XCircle className="h-4 w-4" />
              Reject Lead
            </Button>
          )}
          {permissions.canEdit('leads') && allowedNext.includes('Won') && (
            <Button
              type="button"
              className="bg-emerald-600 hover:bg-emerald-700"
              onClick={() => onRequestWon(liveLead)}
            >
              <CheckCircle2 className="h-4 w-4" />
              Confirm Lead
            </Button>
          )}
          {permissions.canEdit('leads') && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                onOpenChange(false);
                onEdit(liveLead);
              }}
            >
              <Pencil className="h-4 w-4" />
              Edit Lead
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
