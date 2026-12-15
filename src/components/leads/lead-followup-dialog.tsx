'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { FollowUp, FollowUpType, Lead } from '@/types';
import { LEAD_FOLLOW_UP_TYPES } from '@/lib/constants';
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
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { FormField } from '@/components/shared/form-field';

const leadFollowUpSchema = z.object({
  followUpDate: z.string().min(1, 'Follow-up date is required'),
  followUpTime: z.string().trim().min(1, 'Follow-up time is required'),
  type: z.enum(LEAD_FOLLOW_UP_TYPES as [FollowUpType, ...FollowUpType[]]),
  assignedCounsellorId: z.string().optional(),
  notes: z.string().trim().min(2, 'Follow-up notes are required'),
});

type LeadFollowUpFormValues = z.infer<typeof leadFollowUpSchema>;

interface LeadFollowUpDialogProps {
  lead: Lead | null;
  followUp?: FollowUp | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: (message: string) => void;
}

export function LeadFollowUpDialog({
  lead,
  followUp,
  open,
  onOpenChange,
  onSaved,
}: LeadFollowUpDialogProps) {
  const {
    counsellors,
    currentCounsellor,
    permissions,
    addFollowUp,
    updateFollowUp,
    moveLeadStage,
  } = useCRM();
  const isEditing = Boolean(followUp);
  const [moveToFollowUpStage, setMoveToFollowUpStage] = useState(true);

  const activeCounsellors = useMemo(
    () => counsellors.filter((c) => c.status === 'Active'),
    [counsellors]
  );

  const selectableCounsellors = useMemo(() => {
    const currentId = followUp?.assignedCounsellorId ?? lead?.assignedCounsellorId;
    if (!currentId) return activeCounsellors;
    const assigned = counsellors.find((c) => c.id === currentId);
    if (!assigned || assigned.status === 'Active') return activeCounsellors;
    return [assigned, ...activeCounsellors];
  }, [activeCounsellors, counsellors, followUp, lead]);

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<LeadFollowUpFormValues>({
    resolver: zodResolver(leadFollowUpSchema),
    defaultValues: {
      followUpDate: '',
      followUpTime: '10:00',
      type: 'Phone Call',
      assignedCounsellorId: 'UNASSIGNED',
      notes: '',
    },
  });

  useEffect(() => {
    if (!open || !lead) return;
    if (followUp) {
      reset({
        followUpDate: followUp.followUpDate,
        followUpTime: followUp.followUpTime ?? '10:00',
        type: LEAD_FOLLOW_UP_TYPES.includes(followUp.type) ? followUp.type : 'Other',
        assignedCounsellorId: followUp.assignedCounsellorId || 'UNASSIGNED',
        notes: followUp.notes,
      });
    } else {
      reset({
        followUpDate: new Date().toISOString().slice(0, 10),
        followUpTime: '10:00',
        type: 'Phone Call',
        assignedCounsellorId: permissions.canAssignLeads
          ? lead.assignedCounsellorId || 'UNASSIGNED'
          : currentCounsellor?.id || 'UNASSIGNED',
        notes: '',
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, lead?.id, followUp?.id, reset]);

  if (!lead) return null;

  const onSubmit = async (values: LeadFollowUpFormValues) => {
    const counsellorId =
      values.assignedCounsellorId === 'UNASSIGNED'
        ? ''
        : values.assignedCounsellorId ?? '';
    const counsellorName =
      counsellors.find((c) => c.id === counsellorId)?.name ?? 'Unassigned';

    try {
      if (followUp) {
        await updateFollowUp(followUp.id, {
          followUpDate: values.followUpDate,
          followUpTime: values.followUpTime,
          type: values.type,
          assignedCounsellorId: counsellorId,
          assignedCounsellorName: counsellorName,
          notes: values.notes,
        });
        onSaved(`Updated follow-up for "${lead.fullName}".`);
      } else {
        await addFollowUp({
          subjectType: 'Lead',
          subjectId: lead.id,
          leadId: lead.id,
          subjectName: lead.fullName,
          assignedCounsellorId: counsellorId,
          assignedCounsellorName: counsellorName,
          followUpDate: values.followUpDate,
          followUpTime: values.followUpTime,
          type: values.type,
          notes: values.notes,
          status: 'Pending',
        });
        if (moveToFollowUpStage && lead.stage === 'New') {
          await moveLeadStage(lead.id, 'Follow-up');
        }
        onSaved(`Scheduled ${values.type} follow-up for "${lead.fullName}".`);
      }
      onOpenChange(false);
    } catch (err) {
      onSaved(err instanceof Error ? err.message : 'Unable to save follow-up.');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? 'Edit Lead Follow-up' : `Add Follow-up — ${lead.fullName}`}
          </DialogTitle>
          <DialogDescription>
            Schedule and track follow-up communication for this lead.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Follow-up Date"
              htmlFor="lfu-date"
              required
              error={errors.followUpDate?.message}
            >
              <Input id="lfu-date" type="date" {...register('followUpDate')} />
            </FormField>

            <FormField
              label="Follow-up Time"
              htmlFor="lfu-time"
              required
              error={errors.followUpTime?.message}
            >
              <Input id="lfu-time" type="time" {...register('followUpTime')} />
            </FormField>

            <FormField label="Follow-up Type" required error={errors.type?.message}>
              <Controller
                control={control}
                name="type"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {LEAD_FOLLOW_UP_TYPES.map((t) => (
                        <SelectItem key={t} value={t}>
                          {t}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>

            <FormField
              label="Assigned Employee"
              error={errors.assignedCounsellorId?.message}
            >
              {permissions.canAssignLeads ? (
                <Controller
                  control={control}
                  name="assignedCounsellorId"
                  render={({ field }) => (
                    <Select value={field.value ?? 'UNASSIGNED'} onValueChange={field.onChange}>
                      <SelectTrigger>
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
                  )}
                />
              ) : (
                <div className="flex h-9 items-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
                  {currentCounsellor?.name ?? 'Assigned Employee'} (Locked to your account)
                </div>
              )}
            </FormField>
          </div>

          <FormField label="Notes" htmlFor="lfu-notes" required error={errors.notes?.message}>
            <Textarea
              id="lfu-notes"
              placeholder="Call agenda, fee quote follow-up, or next steps..."
              {...register('notes')}
            />
          </FormField>

          {!isEditing && lead.stage === 'New' && (
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={moveToFollowUpStage}
                onChange={(e) => setMoveToFollowUpStage(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-900"
              />
              <span>Move lead to the Follow-ups pipeline stage</span>
            </label>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isEditing ? 'Save Changes' : 'Add Follow-up'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
