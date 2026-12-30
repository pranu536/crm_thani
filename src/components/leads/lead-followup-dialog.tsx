'use client';

import React, { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { FollowUp, FollowUpStatus, FollowUpType, Lead, LeadStage, LostReason } from '@/types';
import {
  FOLLOW_UP_OUTCOMES,
  FOLLOW_UP_STATUSES,
  LEAD_FOLLOW_UP_TYPES,
  LEAD_STAGES,
  LOST_REASONS,
} from '@/lib/constants';
import {
  isTodayOrFutureDate,
  isValidDateString,
  isValidNonZeroTime,
  parseTimeTo24Hour,
  toLocalDateISO,
} from '@/lib/followup-analytics';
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
import { TimePickerInput } from '@/components/shared/time-picker-input';

const VALID_STAGES = new Set<string>([
  'New',
  'Contacted',
  'Interested',
  'Documents Pending',
  'Payment Pending',
  'Converted',
  'Lost',
]);

const followUpActivitySchema = z
  .object({
    activityDate: z.string().trim().min(1, 'Activity date is required'),
    activityTime: z.string().trim().min(1, 'Activity time is required'),
    type: z.string().trim().min(1, 'Communication type is required'),
    status: z.string().trim().min(1, 'Follow-up status is required'),
    remarks: z.string(),
    outcome: z.string().trim().min(1, 'Result / Outcome is required'),
    newStage: z.string().trim().min(1, 'Updated lead stage is required'),
    nextFollowUpDate: z.string().optional(),
    nextFollowUpTime: z.string().optional(),
    lostReason: z.string().optional(),
    lostNotes: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (!isValidDateString(data.activityDate)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Enter a valid activity date.',
        path: ['activityDate'],
      });
    }

    if (!isValidNonZeroTime(data.activityTime)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Enter a valid non-zero activity time.',
        path: ['activityTime'],
      });
    }

    if (!LEAD_FOLLOW_UP_TYPES.includes(data.type as FollowUpType)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Please select a communication type.',
        path: ['type'],
      });
    }

    if (!FOLLOW_UP_STATUSES.includes(data.status as FollowUpStatus)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Please select a valid follow-up status.',
        path: ['status'],
      });
    }

    const trimmedRemarks = data.remarks.trim();
    if (!trimmedRemarks) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Remarks (What Happened) are required.',
        path: ['remarks'],
      });
    } else if (trimmedRemarks.length < 3) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Remarks must be at least 3 characters.',
        path: ['remarks'],
      });
    }

    if (!VALID_STAGES.has(data.newStage)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Please select the updated lead stage.',
        path: ['newStage'],
      });
    }

    const isTerminal = data.newStage === 'Converted' || data.newStage === 'Lost';
    if (!isTerminal) {
      const nextDate = data.nextFollowUpDate?.trim() ?? '';
      if (!nextDate) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Next follow-up date is required before saving.',
          path: ['nextFollowUpDate'],
        });
      } else if (!isValidDateString(nextDate)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Enter a valid next follow-up date.',
          path: ['nextFollowUpDate'],
        });
      } else if (!isTodayOrFutureDate(nextDate)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Next follow-up date must be today or a future date.',
          path: ['nextFollowUpDate'],
        });
      }

      const nextTime = data.nextFollowUpTime?.trim() ?? '';
      if (!nextTime) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Next follow-up time is required before saving.',
          path: ['nextFollowUpTime'],
        });
      } else if (!isValidNonZeroTime(nextTime)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Enter a valid non-zero next follow-up time.',
          path: ['nextFollowUpTime'],
        });
      }
    }

    if (data.newStage === 'Lost') {
      if (!data.lostReason?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Lost reason is required when marking a lead as Lost.',
          path: ['lostReason'],
        });
      }
      if (
        data.lostReason === 'Other' &&
        (!data.lostNotes || data.lostNotes.trim().length < 3)
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Please provide an explanation when selecting Other.',
          path: ['lostNotes'],
        });
      }
    }
  });

type ActivityFormValues = z.infer<typeof followUpActivitySchema>;

interface LeadFollowUpDialogProps {
  lead: Lead | null;
  followUp?: FollowUp | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: (message: string) => void;
}

function normalizeCommunicationType(raw?: string): string {
  if (!raw) return '';
  if (raw === 'Call' || raw === 'WhatsApp' || raw === 'Meeting' || raw === 'Other') {
    return raw;
  }
  if (raw === 'Phone Call') return 'Call';
  if (raw === 'Video Meeting' || raw === 'In-Person') return 'Meeting';
  return 'Other';
}

export function LeadFollowUpDialog({
  lead,
  followUp,
  open,
  onOpenChange,
  onSaved,
}: LeadFollowUpDialogProps) {
  const { recordLeadFollowUpActivity, getCounsellorName } = useCRM();
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const isEditingFollowUp = Boolean(followUp);

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<ActivityFormValues>({
    resolver: zodResolver(followUpActivitySchema),
    defaultValues: {
      activityDate: '',
      activityTime: '',
      type: '',
      status: '',
      remarks: '',
      outcome: '',
      newStage: '',
      nextFollowUpDate: '',
      nextFollowUpTime: '',
      lostReason: '',
      lostNotes: '',
    },
  });

  const watchedStage = useWatch({ control, name: 'newStage' });
  const watchedLostReason = useWatch({ control, name: 'lostReason' });

  useEffect(() => {
    if (!open || !lead) return;

    if (followUp) {
      reset({
        activityDate: followUp.followUpDate || '',
        activityTime: followUp.followUpTime || '',
        type: normalizeCommunicationType(followUp.type),
        status: followUp.status || '',
        remarks: followUp.notes || '',
        outcome: followUp.outcome || '',
        newStage: followUp.newStage || lead.stage,
        nextFollowUpDate: followUp.nextFollowUpDate || lead.nextFollowUpAt || '',
        nextFollowUpTime: followUp.nextFollowUpTime || lead.nextFollowUpTime || '',
        lostReason: lead.lostReason || '',
        lostNotes: lead.lostReasonNotes || '',
      });
    } else {
      reset({
        activityDate: '',
        activityTime: '',
        type: '',
        status: '',
        remarks: '',
        outcome: '',
        newStage: '',
        nextFollowUpDate: '',
        nextFollowUpTime: '',
        lostReason: '',
        lostNotes: '',
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, lead?.id, followUp?.id, reset]);

  if (!lead) return null;

  const isTerminalStage = watchedStage === 'Converted' || watchedStage === 'Lost';
  const todayISO = toLocalDateISO(new Date());

  const handleGuardedOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && isDirty && !isSubmitting) {
      setDiscardConfirmOpen(true);
      return;
    }
    setDiscardConfirmOpen(false);
    setSubmitError(null);
    onOpenChange(nextOpen);
  };

  const onSubmit = async (values: ActivityFormValues) => {
    setSubmitError(null);
    const normalizedActivityTime =
      parseTimeTo24Hour(values.activityTime) ?? values.activityTime.trim();
    const normalizedNextTime = values.nextFollowUpTime?.trim()
      ? (parseTimeTo24Hour(values.nextFollowUpTime) ?? values.nextFollowUpTime.trim())
      : undefined;

    try {
      await recordLeadFollowUpActivity({
        leadId: lead.id,
        followUpId: followUp?.id,
        activityDate: values.activityDate,
        activityTime: normalizedActivityTime,
        type: values.type as FollowUpType,
        status: values.status as FollowUpStatus,
        remarks: values.remarks.trim(),
        outcome: values.outcome.trim(),
        newStage: values.newStage as LeadStage,
        nextFollowUpDate: isTerminalStage ? undefined : values.nextFollowUpDate,
        nextFollowUpTime: isTerminalStage ? undefined : normalizedNextTime,
        lostReason: values.newStage === 'Lost' ? (values.lostReason as LostReason) : undefined,
        lostNotes: values.newStage === 'Lost' ? values.lostNotes?.trim() : undefined,
      });
      setDiscardConfirmOpen(false);
      onSaved(
        isTerminalStage
          ? `Saved ${values.type} activity (${values.status}) and marked "${lead.fullName}" as ${values.newStage}.`
          : `Saved ${values.type} follow-up (${values.status}) for "${lead.fullName}". Next follow-up: ${values.nextFollowUpDate} at ${normalizedNextTime}.`
      );
      onOpenChange(false);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to save follow-up activity.'
      );
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleGuardedOpenChange}>
      <DialogContent
        preventOutsideClose
        className="sm:max-w-[620px] max-h-[92vh] overflow-y-auto"
      >
        <DialogHeader>
          <DialogTitle>
            {isEditingFollowUp ? 'Edit Follow-up Activity' : 'Record Follow-up Activity'} —{' '}
            {lead.fullName}
          </DialogTitle>
          <DialogDescription>
            Log your Call or WhatsApp interaction and schedule the next follow-up. Assigned to{' '}
            {getCounsellorName(lead.assignedCounsellorId)}.
          </DialogDescription>
        </DialogHeader>

        {submitError && (
          <div
            role="alert"
            className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200"
          >
            {submitError}
          </div>
        )}

        {open && discardConfirmOpen && (
          <div
            role="alert"
            className="rounded-xl border border-rose-300 bg-rose-50 p-3.5 text-xs text-rose-900 dark:border-rose-800 dark:bg-rose-950/70 dark:text-rose-200 space-y-2.5"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
              <div>
                <p className="font-semibold">Unsaved Follow-up Activity</p>
                <p className="mt-0.5">
                  You have unsaved follow-up details. Do you want to continue editing or discard this activity?
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setDiscardConfirmOpen(false)}
              >
                Continue Editing
              </Button>
              <Button
                type="button"
                size="sm"
                variant="destructive"
                onClick={() => {
                  setDiscardConfirmOpen(false);
                  onOpenChange(false);
                }}
              >
                Discard Activity
              </Button>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Activity Date"
              htmlFor="lfu-date"
              required
              error={errors.activityDate?.message}
            >
              <Input id="lfu-date" type="date" max="2100-12-31" {...register('activityDate')} />
            </FormField>

            <FormField
              label="Activity Time"
              htmlFor="lfu-time"
              required
              error={errors.activityTime?.message}
            >
              <Controller
                control={control}
                name="activityTime"
                render={({ field }) => (
                  <TimePickerInput
                    id="lfu-time"
                    ariaLabel="Activity Time"
                    value={field.value}
                    onChange={field.onChange}
                    placeholder="Select activity time"
                  />
                )}
              />
            </FormField>

            <FormField label="Communication Type" required error={errors.type?.message}>
              <Controller
                control={control}
                name="type"
                render={({ field }) => (
                  <Select value={field.value || ''} onValueChange={field.onChange}>
                    <SelectTrigger aria-label="Communication Type">
                      <SelectValue placeholder="Select type" />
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

            <FormField label="Follow-up Status" required error={errors.status?.message}>
              <Controller
                control={control}
                name="status"
                render={({ field }) => (
                  <Select value={field.value || ''} onValueChange={field.onChange}>
                    <SelectTrigger aria-label="Follow-up Status">
                      <SelectValue placeholder="Select status" />
                    </SelectTrigger>
                    <SelectContent>
                      {FOLLOW_UP_STATUSES.map((st) => (
                        <SelectItem key={st} value={st}>
                          {st}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>

            <FormField label="Result / Outcome" required error={errors.outcome?.message}>
              <Controller
                control={control}
                name="outcome"
                render={({ field }) => (
                  <Select value={field.value || ''} onValueChange={field.onChange}>
                    <SelectTrigger aria-label="Result / Outcome">
                      <SelectValue placeholder="Select outcome" />
                    </SelectTrigger>
                    <SelectContent>
                      {FOLLOW_UP_OUTCOMES.map((o) => (
                        <SelectItem key={o} value={o}>
                          {o}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>

            <FormField label="Updated Lead Stage" required error={errors.newStage?.message}>
              <Controller
                control={control}
                name="newStage"
                render={({ field }) => (
                  <Select value={field.value || ''} onValueChange={field.onChange}>
                    <SelectTrigger aria-label="Updated Lead Stage">
                      <SelectValue placeholder="Select updated stage" />
                    </SelectTrigger>
                    <SelectContent>
                      {LEAD_STAGES.map((st) => (
                        <SelectItem key={st.id} value={st.id}>
                          {st.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>
          </div>

          <FormField
            label="What Happened (Remarks)"
            htmlFor="lfu-notes"
            required
            error={errors.remarks?.message}
          >
            <Textarea
              id="lfu-notes"
              placeholder="Summarize the call/WhatsApp discussion, client interest, documents requested..."
              {...register('remarks')}
            />
          </FormField>

          {!isTerminalStage && (
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                label="Next Follow-up Date"
                htmlFor="lfu-next-date"
                required
                error={errors.nextFollowUpDate?.message}
              >
                <Input
                  id="lfu-next-date"
                  type="date"
                  min={todayISO}
                  {...register('nextFollowUpDate')}
                />
              </FormField>

              <FormField
                label="Next Follow-up Time"
                htmlFor="lfu-next-time"
                required
                error={errors.nextFollowUpTime?.message}
              >
                <Controller
                  control={control}
                  name="nextFollowUpTime"
                  render={({ field }) => (
                    <TimePickerInput
                      id="lfu-next-time"
                      ariaLabel="Next Follow-up Time"
                      value={field.value}
                      onChange={field.onChange}
                      placeholder="Select next time"
                    />
                  )}
                />
              </FormField>
            </div>
          )}

          {watchedStage === 'Lost' && (
            <div className="grid gap-4 sm:grid-cols-2 rounded-lg border border-rose-200 bg-rose-50/50 p-3 dark:border-rose-900 dark:bg-rose-950/30">
              <FormField label="Lost Reason" required error={errors.lostReason?.message}>
                <Controller
                  control={control}
                  name="lostReason"
                  render={({ field }) => (
                    <Select value={field.value ?? ''} onValueChange={field.onChange}>
                      <SelectTrigger aria-label="Lost Reason">
                        <SelectValue placeholder="Select lost reason" />
                      </SelectTrigger>
                      <SelectContent>
                        {LOST_REASONS.map((r) => (
                          <SelectItem key={r} value={r}>
                            {r}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </FormField>

              <FormField
                label={watchedLostReason === 'Other' ? 'Explanation' : 'Lost Notes (Optional)'}
                htmlFor="lfu-lost-notes"
                required={watchedLostReason === 'Other'}
                error={errors.lostNotes?.message}
              >
                <Input
                  id="lfu-lost-notes"
                  placeholder="Details about why the lead was lost..."
                  {...register('lostNotes')}
                />
              </FormField>
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => handleGuardedOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isEditingFollowUp ? 'Save Follow-up Changes' : 'Save Follow-up'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
