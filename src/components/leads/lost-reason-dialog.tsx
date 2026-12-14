'use client';

import React, { useEffect } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { XCircle } from 'lucide-react';
import type { Lead, LostReason } from '@/types';
import { LOST_REASONS } from '@/lib/constants';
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

const lostReasonSchema = z
  .object({
    reason: z.enum(LOST_REASONS as [LostReason, ...LostReason[]]),
    explanation: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.reason === 'Other' && (!data.explanation || data.explanation.trim().length < 3)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Please provide an explanation when selecting Other.',
        path: ['explanation'],
      });
    }
  });

type LostReasonFormValues = z.infer<typeof lostReasonSchema>;

interface LostReasonDialogProps {
  lead: Lead | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onMarkedLost: (message: string) => void;
}

export function LostReasonDialog({
  lead,
  open,
  onOpenChange,
  onMarkedLost,
}: LostReasonDialogProps) {
  const { markLeadAsLost, getCounsellorName } = useCRM();

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<LostReasonFormValues>({
    resolver: zodResolver(lostReasonSchema),
    defaultValues: {
      reason: 'Budget Issues',
      explanation: '',
    },
  });

  const selectedReason = useWatch({ control, name: 'reason' });

  useEffect(() => {
    if (!open) return;
    reset({
      reason: lead?.lostReason ?? 'Budget Issues',
      explanation: lead?.lostReasonNotes ?? '',
    });
  }, [open, lead, reset]);

  if (!lead) return null;

  const onSubmit = async (values: LostReasonFormValues) => {
    try {
      await markLeadAsLost(lead.id, values.reason, values.explanation);
      onMarkedLost(`Rejected "${lead.fullName}" (${values.reason}).`);
      onOpenChange(false);
    } catch (err) {
      onMarkedLost(err instanceof Error ? err.message : 'Unable to reject lead.');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
              <XCircle className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle>Reject Lead</DialogTitle>
              <DialogDescription>
                Select a rejection reason for {lead.fullName}.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs text-slate-600 space-y-0.5 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
            <p>
              <span className="font-medium text-slate-800 dark:text-slate-100">Lead:</span> {lead.fullName} (
              {lead.interestedDestination})
            </p>
            <p>
              <span className="font-medium text-slate-800 dark:text-slate-100">Assigned Employee:</span>{' '}
              {getCounsellorName(lead.assignedCounsellorId)}
            </p>
          </div>

          <FormField label="Rejection Reason" required error={errors.reason?.message}>
            <Controller
              control={control}
              name="reason"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger aria-label="Rejection Reason">
                    <SelectValue placeholder="Select reason" />
                  </SelectTrigger>
                  <SelectContent>
                    {LOST_REASONS.map((reason) => (
                      <SelectItem key={reason} value={reason}>
                        {reason}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </FormField>

          <FormField
            label={selectedReason === 'Other' ? 'Explanation' : 'Additional Notes (Optional)'}
            htmlFor="lost-explanation"
            required={selectedReason === 'Other'}
            error={errors.explanation?.message}
          >
            <Textarea
              id="lost-explanation"
              placeholder={
                selectedReason === 'Other'
                  ? 'Please explain why this lead was rejected...'
                  : 'Optional context for future review...'
              }
              {...register('explanation')}
            />
          </FormField>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="destructive" disabled={isSubmitting}>
              Reject Lead
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
