'use client';

import React, { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { FollowUp, FollowUpType, Lead, LeadStage, LostReason } from '@/types';
import {
  FOLLOW_UP_OUTCOMES,
  LEAD_FOLLOW_UP_TYPES,
  LEAD_STAGES,
  LOST_REASONS,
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

const followUpActivitySchema = z
  .object({
    activityDate: z.string().min(1, 'Activity date is required'),
    activityTime: z.string().trim().min(1, 'Activity time is required'),
    type: z.enum(LEAD_FOLLOW_UP_TYPES as [FollowUpType, ...FollowUpType[]]),
    remarks: z.string().trim().min(3, 'Remarks (What Happened) are required'),
    outcome: z.string().trim().min(1, 'Result / Outcome is required'),
    newStage: z.enum([
      'New',
      'Contacted',
      'Interested',
      'Documents Pending',
      'Payment Pending',
      'Converted',
      'Lost',
    ]),
    nextFollowUpDate: z.string().optional(),
    nextFollowUpTime: z.string().optional(),
    lostReason: z.string().optional(),
    lostNotes: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    const isTerminal = data.newStage === 'Converted' || data.newStage === 'Lost';
    if (!isTerminal) {
      if (!data.nextFollowUpDate?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Next follow-up date is required before completing.',
          path: ['nextFollowUpDate'],
        });
      }
      if (!data.nextFollowUpTime?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Next follow-up time is required before completing.',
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

function getDefaultNextDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
}

function normalizeCommunicationType(raw?: string): FollowUpType {
  if (raw === 'Call' || raw === 'WhatsApp' || raw === 'Meeting' || raw === 'Other') {
    return raw;
  }
  if (raw === 'Phone Call') return 'Call';
  if (raw === 'Video Meeting' || raw === 'In-Person') return 'Meeting';
  return 'Call';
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
      activityTime: '10:00',
      type: 'Call',
      remarks: '',
      outcome: FOLLOW_UP_OUTCOMES[0],
      newStage: 'Contacted',
      nextFollowUpDate: '',
      nextFollowUpTime: '10:00',
      lostReason: '',
      lostNotes: '',
    },
  });

  const watchedStage = useWatch({ control, name: 'newStage' });
  const watchedLostReason = useWatch({ control, name: 'lostReason' });

  useEffect(() => {
    if (!open || !lead) return;
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const defaultNextStage: LeadStage =
      lead.stage === 'New' ? 'Contacted' : lead.stage;

    reset({
      activityDate: todayStr,
      activityTime: timeStr,
      type: normalizeCommunicationType(followUp?.type),
      remarks: '',
      outcome: '',
      newStage: defaultNextStage,
      nextFollowUpDate: getDefaultNextDate(),
      nextFollowUpTime: lead.nextFollowUpTime || '10:00',
      lostReason: '',
      lostNotes: '',
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, lead?.id, followUp?.id, reset]);

  if (!lead) return null;

  const isTerminalStage = watchedStage === 'Converted' || watchedStage === 'Lost';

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
    try {
      await recordLeadFollowUpActivity({
        leadId: lead.id,
        activityDate: values.activityDate,
        activityTime: values.activityTime,
        type: values.type,
        remarks: values.remarks.trim(),
        outcome: values.outcome.trim(),
        newStage: values.newStage,
        nextFollowUpDate: isTerminalStage ? undefined : values.nextFollowUpDate,
        nextFollowUpTime: isTerminalStage ? undefined : values.nextFollowUpTime,
        lostReason: values.newStage === 'Lost' ? (values.lostReason as LostReason) : undefined,
        lostNotes: values.newStage === 'Lost' ? values.lostNotes?.trim() : undefined,
      });
      setDiscardConfirmOpen(false);
      onSaved(
        isTerminalStage
          ? `Recorded ${values.type} activity and marked "${lead.fullName}" as ${values.newStage}.`
          : `Recorded ${values.type} activity for "${lead.fullName}". Next follow-up set for ${values.nextFollowUpDate} at ${values.nextFollowUpTime}.`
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
      <DialogContent className="sm:max-w-[600px] max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Record Follow-up Activity — {lead.fullName}</DialogTitle>
          <DialogDescription>
            Log your Call or WhatsApp interaction and schedule the mandatory next follow-up.
            Assigned to {getCounsellorName(lead.assignedCounsellorId)}.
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
              <Input id="lfu-date" type="date" {...register('activityDate')} />
            </FormField>

            <FormField
              label="Activity Time"
              htmlFor="lfu-time"
              required
              error={errors.activityTime?.message}
            >
              <Input id="lfu-time" type="time" {...register('activityTime')} />
            </FormField>

            <FormField label="Communication Type" required error={errors.type?.message}>
              <Controller
                control={control}
                name="type"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger aria-label="Communication Type">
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

            <FormField label="Result / Outcome" required error={errors.outcome?.message}>
              <Controller
                control={control}
                name="outcome"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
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

          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Updated Lead Stage" required error={errors.newStage?.message}>
              <Controller
                control={control}
                name="newStage"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger aria-label="Updated Lead Stage">
                      <SelectValue />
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

            {!isTerminalStage && (
              <>
                <FormField
                  label="Next Follow-up Date"
                  htmlFor="lfu-next-date"
                  required
                  error={errors.nextFollowUpDate?.message}
                >
                  <Input id="lfu-next-date" type="date" {...register('nextFollowUpDate')} />
                </FormField>

                <FormField
                  label="Next Follow-up Time"
                  htmlFor="lfu-next-time"
                  required
                  error={errors.nextFollowUpTime?.message}
                >
                  <Input id="lfu-next-time" type="time" {...register('nextFollowUpTime')} />
                </FormField>
              </>
            )}
          </div>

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
              Complete &amp; Save Follow-up
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
