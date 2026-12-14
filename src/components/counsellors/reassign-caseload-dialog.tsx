'use client';

import React, { useMemo, useState } from 'react';
import { ArrowRightLeft } from 'lucide-react';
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
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { FormField } from '@/components/shared/form-field';

interface ReassignCaseloadDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sourceCounsellor: Counsellor | null;
  onReassigned: (message: string) => void;
}

export function ReassignCaseloadDialog({
  open,
  onOpenChange,
  sourceCounsellor,
  onReassigned,
}: ReassignCaseloadDialogProps) {
  const { counsellors, leads, customers, reassignCounsellorCaseload } = useCRM();
  const [targetCounsellorId, setTargetCounsellorId] = useState('');
  const [includeLeads, setIncludeLeads] = useState(true);
  const [includeCustomers, setIncludeCustomers] = useState(true);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const targetOptions = useMemo(
    () =>
      counsellors.filter(
        (c) => c.status === 'Active' && c.id !== sourceCounsellor?.id
      ),
    [counsellors, sourceCounsellor]
  );

  if (!sourceCounsellor) return null;

  const assignedLeadsCount = leads.filter(
    (l) => l.assignedCounsellorId === sourceCounsellor.id
  ).length;
  const assignedCustomersCount = customers.filter(
    (c) => c.assignedCounsellorId === sourceCounsellor.id
  ).length;

  const effectiveTargetId = targetOptions.some((c) => c.id === targetCounsellorId)
    ? targetCounsellorId
    : targetOptions[0]?.id ?? '';

  const nothingToMove =
    (!includeLeads || assignedLeadsCount === 0) &&
    (!includeCustomers || assignedCustomersCount === 0);

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveTargetId || nothingToMove) return;
    setSubmitting(true);
    try {
      const { movedLeads, movedCustomers } = await reassignCounsellorCaseload(
        sourceCounsellor.id,
        effectiveTargetId,
        {
          includeLeads,
          includeCustomers,
          note: note.trim() || undefined,
        }
      );
      const targetName =
        counsellors.find((c) => c.id === effectiveTargetId)?.name ?? 'Selected Employee';
      onReassigned(
        `Reassigned ${movedLeads} lead(s) and ${movedCustomers} client(s) from ${sourceCounsellor.name} to ${targetName}. Assignment history preserved.`
      );
      setNote('');
      onOpenChange(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
              <ArrowRightLeft className="h-4 w-4" />
            </div>
            <div>
              <DialogTitle>Reassign Caseload — {sourceCounsellor.name}</DialogTitle>
              <DialogDescription>
                Transfer assigned leads and clients to another active employee while keeping full
                assignment history.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {assignedLeadsCount === 0 && assignedCustomersCount === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 p-5 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
            {sourceCounsellor.name} currently has no assigned leads or clients to reassign.
          </div>
        ) : targetOptions.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 p-5 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
            Add another Active employee before reassigning {sourceCounsellor.name}&apos;s caseload.
          </div>
        ) : (
          <form onSubmit={handleConfirm} className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-800/50">
              <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={includeLeads}
                  onChange={(e) => setIncludeLeads(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-900"
                />
                <span>
                  Leads (<strong>{assignedLeadsCount}</strong>)
                </span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={includeCustomers}
                  onChange={(e) => setIncludeCustomers(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-900"
                />
                <span>
                  Clients (<strong>{assignedCustomersCount}</strong>)
                </span>
              </label>
            </div>

            <FormField label="Transfer To Active Employee" required>
              <Select value={effectiveTargetId} onValueChange={setTargetCounsellorId}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose active employee" />
                </SelectTrigger>
                <SelectContent>
                  {targetOptions.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name} — {c.specialization}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <FormField label="Reassignment Note (Optional)" htmlFor="reassign-note">
              <Input
                id="reassign-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Employee departing / workload balancing"
              />
            </FormField>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!effectiveTargetId || nothingToMove || submitting}>
                {submitting ? 'Reassigning...' : 'Confirm Reassignment'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
