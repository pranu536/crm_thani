'use client';

import React, { useMemo, useState } from 'react';
import { Award, KeyRound, Mail, Phone, Search, X } from 'lucide-react';
import type { Counsellor } from '@/types';
import { useCRM } from '@/context/crm-context';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { StatusBadge } from '@/components/shared/status-badge';
import { formatDate } from '@/lib/utils';
import { formatPhoneForDisplay, matchesPhoneSearch } from '@/lib/phone';

interface CounsellorProfileDialogProps {
  counsellor: Counsellor | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CounsellorProfileDialog({
  counsellor,
  open,
  onOpenChange,
}: CounsellorProfileDialogProps) {
  const { leads, customers } = useCRM();
  const [leadSearchState, setLeadSearchState] = useState<{
    counsellorId: string;
    query: string;
  }>({ counsellorId: '', query: '' });

  const leadSearch =
    counsellor && leadSearchState.counsellorId === counsellor.id
      ? leadSearchState.query
      : '';

  const assignedLeads = useMemo(
    () =>
      counsellor
        ? leads.filter((l) => l.assignedCounsellorId === counsellor.id)
        : [],
    [leads, counsellor]
  );

  const filteredAssignedLeads = useMemo(() => {
    const q = leadSearch.trim().toLowerCase();
    if (!q) return assignedLeads;
    return assignedLeads.filter(
      (l) =>
        l.fullName.toLowerCase().includes(q) ||
        matchesPhoneSearch(l.phone, q) ||
        (l.email ?? '').toLowerCase().includes(q) ||
        l.interestedDestination.toLowerCase().includes(q) ||
        l.interestedVisaType.toLowerCase().includes(q)
    );
  }, [assignedLeads, leadSearch]);

  if (!counsellor) return null;

  const assignedCustomers = customers.filter(
    (c) => c.assignedCounsellorId === counsellor.id
  );
  const convertedCustomerLeadIds = new Set(
    customers.map((c) => c.sourceLeadId).filter((id): id is string => Boolean(id))
  );

  const isLeadConvertedInDb = (lead: (typeof assignedLeads)[number]) =>
    Boolean(
      lead.convertedCustomerId ||
        convertedCustomerLeadIds.has(lead.id) ||
        (lead.stage === 'Converted' && lead.status === 'Converted')
    );

  const convertedLeads = assignedLeads.filter(isLeadConvertedInDb).length;
  const totalManaged = assignedLeads.length + assignedCustomers.length;
  const conversionRate =
    totalManaged > 0
      ? Math.round(((convertedLeads + assignedCustomers.length) / totalManaged) * 100)
      : 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent preventOutsideClose className="sm:max-w-[680px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex flex-wrap items-start justify-between gap-3 pr-6">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-900 text-sm font-semibold text-white">
                {counsellor.avatarInitials}
              </div>
              <div>
                <DialogTitle className="text-xl">{counsellor.name}</DialogTitle>
                <DialogDescription className="mt-0.5">
                  {counsellor.specialization}
                </DialogDescription>
              </div>
            </div>
            <StatusBadge status={counsellor.status} />
          </div>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
              <p className="text-xs text-slate-500 dark:text-slate-400">Assigned Leads</p>
              <p className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100">
                {assignedLeads.length}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
              <p className="text-xs text-slate-500 dark:text-slate-400">Assigned Clients</p>
              <p className="mt-1 text-xl font-bold text-emerald-700 dark:text-emerald-400">
                {assignedCustomers.length}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
              <p className="text-xs text-slate-500 dark:text-slate-400">Conversion Performance</p>
              <p className="mt-1 text-xl font-bold text-blue-600 dark:text-blue-400">
                {conversionRate}%
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-4 rounded-lg border border-slate-200 p-3.5 text-sm text-slate-700 dark:border-slate-800 dark:text-slate-300">
            <span className="flex items-center gap-1.5">
              <Mail className="h-4 w-4 text-slate-400" />
              {counsellor.email}
            </span>
            <span className="flex items-center gap-1.5">
              <Phone className="h-4 w-4 text-slate-400" />
              {formatPhoneForDisplay(counsellor.phone)}
            </span>
            <span className="flex items-center gap-1.5">
              <Award className="h-4 w-4 text-slate-400" />
              Joined {formatDate(counsellor.joinedDate)} · Target {counsellor.targetConversions}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/40">
            <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
              <KeyRound className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <span>
                {counsellor.account
                  ? `Login Account (${counsellor.account.accountId}): ${counsellor.account.loginEmail}`
                  : 'No login account linked yet'}
              </span>
            </div>
            {counsellor.account && (
              <StatusBadge
                status={
                  counsellor.status !== 'Inactive' && counsellor.account.enabled
                    ? 'Active'
                    : 'Inactive'
                }
              />
            )}
          </div>

          <Separator />

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Assigned Leads ({filteredAssignedLeads.length}
                  {leadSearch.trim() ? ` of ${assignedLeads.length}` : ''})
                </h4>
              </div>
              {assignedLeads.length > 0 && (
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <Input
                    value={leadSearch}
                    onChange={(e) =>
                      setLeadSearchState({
                        counsellorId: counsellor.id,
                        query: e.target.value,
                      })
                    }
                    placeholder="Search assigned leads by name or phone..."
                    aria-label="Search assigned leads"
                    className="h-8 pl-8 pr-7 text-xs"
                  />
                  {leadSearch && (
                    <button
                      type="button"
                      onClick={() =>
                        setLeadSearchState({ counsellorId: counsellor.id, query: '' })
                      }
                      aria-label="Clear assigned leads search"
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              )}
              <div className="max-h-48 space-y-2 overflow-y-auto rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
                {filteredAssignedLeads.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 p-2">
                    {assignedLeads.length === 0
                      ? 'No leads currently assigned.'
                      : 'No assigned leads match your search.'}
                  </p>
                ) : (
                  filteredAssignedLeads.map((l) => {
                    const displayStatus = isLeadConvertedInDb(l)
                      ? 'Converted'
                      : l.stage || l.status;
                    return (
                      <div
                        key={l.id}
                        className="flex items-center justify-between gap-2 rounded-md bg-slate-50 px-2.5 py-2 dark:bg-slate-800/60"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                            {l.fullName}
                          </p>
                          <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                            {formatPhoneForDisplay(l.phone)} · {l.interestedDestination} ·{' '}
                            {l.interestedVisaType}
                          </p>
                        </div>
                        <StatusBadge status={displayStatus} />
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Assigned Clients ({assignedCustomers.length})
              </h4>
              <div className="max-h-56 space-y-2 overflow-y-auto rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
                {assignedCustomers.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 p-2">
                    No clients currently assigned.
                  </p>
                ) : (
                  assignedCustomers.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between gap-2 rounded-md bg-slate-50 px-2.5 py-2 dark:bg-slate-800/60"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                          {c.fullName}
                        </p>
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {c.customerCode} · {c.interestedDestination}
                        </p>
                      </div>
                      <StatusBadge status={c.status} />
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
