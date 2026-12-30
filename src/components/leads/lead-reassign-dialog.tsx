'use client';

import React, { useMemo, useState } from 'react';
import { ArrowRightLeft } from 'lucide-react';
import type { Lead } from '@/types';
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
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { FormField } from '@/components/shared/form-field';

interface LeadReassignDialogProps {
  lead: Lead | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onReassigned: (message: string) => void;
}

export function LeadReassignDialog({
  lead,
  open,
  onOpenChange,
  onReassigned,
}: LeadReassignDialogProps) {
  const { counsellors, reassignLeadWithReason, getCounsellorName } = useCRM();
  const [newCounsellorId, setNewCounsellorId] = useState('');
  const [reason, setReason] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const activeCandidates = useMemo(
    () =>
      counsellors.filter(
        (c) => c.status === 'Active' && c.id !== lead?.assignedCounsellorId
      ),
    [counsellors, lead?.assignedCounsellorId]
  );

  const selectedCounsellorId = activeCandidates.some((c) => c.id === newCounsellorId)
    ? newCounsellorId
    : (activeCandidates[0]?.id ?? '');

  if (!lead) return null;

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setNewCounsellorId('');
      setReason('');
      setErrorMsg(null);
    }
    onOpenChange(nextOpen);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!selectedCounsellorId) {
      setErrorMsg('Please select a new employee.');
      return;
    }
    if (reason.trim().length < 3) {
      setErrorMsg('Reason for reassignment is required (at least 3 characters).');
      return;
    }

    setSubmitting(true);
    try {
      await reassignLeadWithReason(lead.id, selectedCounsellorId, reason.trim());
      onReassigned(
        `Reassigned "${lead.fullName}" to ${getCounsellorName(selectedCounsellorId)}.`
      );
      handleDialogOpenChange(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reassign lead.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleDialogOpenChange}>
      <DialogContent preventOutsideClose className="sm:max-w-[480px]">
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
              <ArrowRightLeft className="h-4 w-4" />
            </div>
            <div>
              <DialogTitle>Reassign Lead</DialogTitle>
              <DialogDescription>
                Transfer ownership while preserving all follow-up history and remarks.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs space-y-1 dark:border-slate-800 dark:bg-slate-800/60">
            <p className="text-slate-700 dark:text-slate-200">
              <span className="font-semibold">Lead Name:</span> {lead.fullName}
            </p>
            <p className="text-slate-600 dark:text-slate-300">
              <span className="font-semibold">Current Employee:</span>{' '}
              {getCounsellorName(lead.assignedCounsellorId)}
            </p>
          </div>

          <FormField label="New Employee" required>
            <Select value={selectedCounsellorId} onValueChange={setNewCounsellorId}>
              <SelectTrigger aria-label="New Employee">
                <SelectValue placeholder="Select active employee" />
              </SelectTrigger>
              <SelectContent>
                {activeCandidates.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name} ({c.specialization})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>

          <FormField label="Reason for Reassignment" htmlFor="reassign-reason" required>
            <Textarea
              id="reassign-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain why this lead is being reassigned..."
            />
          </FormField>

          {errorMsg && (
            <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{errorMsg}</p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => handleDialogOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting || activeCandidates.length === 0}>
              Confirm Reassignment
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
