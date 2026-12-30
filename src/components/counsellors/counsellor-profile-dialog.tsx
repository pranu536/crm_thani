'use client';

import React from 'react';
import { ArrowRightLeft, Award, KeyRound, Mail, Pencil, Phone, UserPlus } from 'lucide-react';
import type { Counsellor } from '@/types';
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
import { Separator } from '@/components/ui/separator';
import { StatusBadge } from '@/components/shared/status-badge';
import { formatDate } from '@/lib/utils';

interface CounsellorProfileDialogProps {
  counsellor: Counsellor | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: (counsellor: Counsellor) => void;
  onAssignLead: (counsellor: Counsellor) => void;
  onReassignCaseload?: (counsellor: Counsellor) => void;
}

export function CounsellorProfileDialog({
  counsellor,
  open,
  onOpenChange,
  onEdit,
  onAssignLead,
  onReassignCaseload,
}: CounsellorProfileDialogProps) {
  const { leads, customers } = useCRM();

  if (!counsellor) return null;

  const assignedLeads = leads.filter((l) => l.assignedCounsellorId === counsellor.id);
  const assignedCustomers = customers.filter(
    (c) => c.assignedCounsellorId === counsellor.id
  );
  const convertedLeads = assignedLeads.filter(
    (l) => l.stage === 'Converted' || l.status === 'Converted'
  ).length;
  const totalManaged = assignedLeads.length + assignedCustomers.length;
  const conversionRate =
    totalManaged > 0
      ? Math.round(((convertedLeads + assignedCustomers.length) / totalManaged) * 100)
      : 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[660px]">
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
              {counsellor.phone}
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
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Assigned Leads ({assignedLeads.length})
              </h4>
              <div className="max-h-48 space-y-2 overflow-y-auto rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
                {assignedLeads.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 p-2">No leads currently assigned.</p>
                ) : (
                  assignedLeads.map((l) => (
                    <div
                      key={l.id}
                      className="flex items-center justify-between gap-2 rounded-md bg-slate-50 px-2.5 py-2 dark:bg-slate-800/60"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                          {l.fullName}
                        </p>
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {l.interestedDestination} · {l.interestedVisaType}
                        </p>
                      </div>
                      <StatusBadge status={l.status} />
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Assigned Clients ({assignedCustomers.length})
              </h4>
              <div className="max-h-48 space-y-2 overflow-y-auto rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
                {assignedCustomers.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 p-2">No clients currently assigned.</p>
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

        <DialogFooter className="gap-2">
          {onReassignCaseload && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                onOpenChange(false);
                onReassignCaseload(counsellor);
              }}
            >
              <ArrowRightLeft className="h-4 w-4" />
              Reassign Caseload
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              onOpenChange(false);
              onAssignLead(counsellor);
            }}
          >
            <UserPlus className="h-4 w-4" />
            Assign Lead
          </Button>
          <Button
            type="button"
            onClick={() => {
              onOpenChange(false);
              onEdit(counsellor);
            }}
          >
            <Pencil className="h-4 w-4" />
            Edit Profile
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
