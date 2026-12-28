'use client';

import React, { useState } from 'react';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { FormField } from '@/components/shared/form-field';
import { StatusBadge } from '@/components/shared/status-badge';

interface AssignLeadDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  counsellor: Counsellor | null;
  onAssigned: (message: string) => void;
}

export function AssignLeadDialog({
  open,
  onOpenChange,
  counsellor,
  onAssigned,
}: AssignLeadDialogProps) {
  const { leads, assignLeadToCounsellor, getCounsellorName } = useCRM();
  const [selectedLeadId, setSelectedLeadId] = useState('');

  const availableLeads = leads.filter(
    (l) =>
      l.stage !== 'Converted' &&
      l.stage !== 'Lost' &&
      l.status !== 'Converted' &&
      l.assignedCounsellorId !== counsellor?.id
  );

  const effectiveLeadId = availableLeads.some((l) => l.id === selectedLeadId)
    ? selectedLeadId
    : availableLeads[0]?.id ?? '';

  if (!counsellor) return null;

  const selectedLead = leads.find((l) => l.id === effectiveLeadId);

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveLeadId || !selectedLead) return;
    await assignLeadToCounsellor(effectiveLeadId, counsellor.id);
    onAssigned(`Assigned lead "${selectedLead.fullName}" to ${counsellor.name}.`);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[460px]">
        <DialogHeader>
          <DialogTitle>Assign Lead to {counsellor.name}</DialogTitle>
          <DialogDescription>
            Reassign an active enquiry to {counsellor.name} ({counsellor.specialization}).
          </DialogDescription>
        </DialogHeader>

        {availableLeads.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 p-5 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
            {leads.length === 0
              ? 'No leads added yet. Add a lead first before assigning.'
              : `All active leads are already assigned to ${counsellor.name} or converted.`}
          </div>
        ) : (
          <form onSubmit={handleConfirm} className="space-y-4">
            <FormField label="Select Lead to Assign" required>
              <Select value={effectiveLeadId} onValueChange={setSelectedLeadId}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose a lead" />
                </SelectTrigger>
                <SelectContent>
                  {availableLeads.map((lead) => (
                    <SelectItem key={lead.id} value={lead.id}>
                      {lead.fullName} — {lead.interestedDestination} ({lead.status})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            {selectedLead && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1 dark:border-slate-800 dark:bg-slate-800/60">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">{selectedLead.fullName}</span>
                  <StatusBadge status={selectedLead.status} />
                </div>
                <p className="text-slate-600 dark:text-slate-300">
                  {selectedLead.interestedDestination} · {selectedLead.interestedVisaType}
                </p>
                <p className="text-slate-500 dark:text-slate-400">
                  Current employee: {getCounsellorName(selectedLead.assignedCounsellorId)}
                </p>
              </div>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!effectiveLeadId}>
                Assign Lead
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
