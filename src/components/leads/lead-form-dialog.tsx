'use client';

import React, { useEffect, useMemo } from 'react';
import Link from 'next/link';
import { AlertTriangle, ExternalLink } from 'lucide-react';
import { useForm, Controller, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type {
  ImmigrationServiceCategory,
  Lead,
  LeadSource,
  LeadStage,
  LeadStatus,
  LostReason,
  ServiceSpecificDetails,
} from '@/types';
import {
  ALLOWED_STAGE_TRANSITIONS,
  EXPERIENCE_LEVELS,
  IMMIGRATION_SERVICES,
  LEAD_SOURCES,
  LEAD_STAGES,
  LEAD_STATUSES,
  LOST_REASONS,
  QUALIFICATION_LEVELS,
  VISA_TYPES,
  formatLeadStatusLabel,
} from '@/lib/constants';
import {
  findDuplicateLeadByPhone,
  isValidPhoneNumber,
  normalizePhoneNumber,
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
import { CountrySelect } from '@/components/shared/country-select';
import { ServiceSpecificSection } from '@/components/shared/service-specific-fields';

const leadSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name is required'),
    email: z
      .string()
      .trim()
      .refine(
        (val) => !val || z.string().email().safeParse(val).success,
        'Enter a valid email address'
      )
      .optional(),
    phone: z
      .string()
      .trim()
      .min(7, 'Phone number must be at least 7 digits')
      .refine(
        isValidPhoneNumber,
        'Enter a valid phone number (7–15 digits; numbers, +, spaces, hyphens, parentheses only)'
      ),
    currentCity: z.string().trim().optional(),
    age: z.string().optional(),
    experienceLevel: z.string().optional(),
    highestQualification: z.string().optional(),
    interestedDestination: z.string().trim().min(2, 'Destination is required'),
    interestedVisaType: z.string().trim().min(2, 'Visa category is required'),
    serviceCategory: z.string().optional(),
    serviceSubcategory: z.string().optional(),
    serviceDetails: z.record(z.string(), z.string().optional()).optional(),
    source: z.string().optional(),
    referralName: z.string().trim().optional(),
    partnerAgencyName: z.string().trim().optional(),
    assignedCounsellorId: z.string().min(1, 'Assigned employee is required'),
    stage: z.enum([
      'New',
      'Contacted',
      'Interested',
      'Documents Pending',
      'Payment Pending',
      'Converted',
      'Lost',
    ]),
    status: z.enum(LEAD_STATUSES as [LeadStatus, ...LeadStatus[]]).optional(),
    nextFollowUpAt: z.string().optional(),
    nextFollowUpTime: z.string().optional(),
    lostReason: z.string().optional(),
    lostReasonNotes: z.string().optional(),
    createdDate: z.string().optional(),
    lastContactDate: z.string().optional(),
    negotiationNotes: z.string().optional(),
    notes: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (!data.assignedCounsellorId || data.assignedCounsellorId === 'UNASSIGNED') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Assigned employee is required.',
        path: ['assignedCounsellorId'],
      });
    }
    const isTerminal = data.stage === 'Converted' || data.stage === 'Lost';
    if (!isTerminal) {
      if (!data.nextFollowUpAt?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Next follow-up date is required.',
          path: ['nextFollowUpAt'],
        });
      }
      if (!data.nextFollowUpTime?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Next follow-up time is required.',
          path: ['nextFollowUpTime'],
        });
      }
    }
    if (data.stage === 'Lost') {
      if (!data.lostReason?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Lost reason is required when stage is Lost.',
          path: ['lostReason'],
        });
      }
      if (data.lostReason === 'Other' && (!data.lostReasonNotes || data.lostReasonNotes.trim().length < 3)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Please provide an explanation when selecting Other.',
          path: ['lostReasonNotes'],
        });
      }
    }
  });

type LeadFormValues = z.infer<typeof leadSchema>;

interface LeadFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lead?: Lead | null;
  onSaved: (message: string) => void;
  onOpenExistingLead?: (lead: Lead) => void;
}

export function LeadFormDialog({
  open,
  onOpenChange,
  lead,
  onSaved,
  onOpenExistingLead,
}: LeadFormDialogProps) {
  const {
    leads,
    counsellors,
    settings,
    permissions,
    currentCounsellor,
    addLead,
    updateLead,
    markLeadAsLost,
    getCounsellorName,
  } = useCRM();
  const isEditing = Boolean(lead);

  const activeCounsellors = useMemo(
    () => counsellors.filter((c) => c.status === 'Active'),
    [counsellors]
  );

  const selectableCounsellors = useMemo(() => {
    if (!lead?.assignedCounsellorId) return activeCounsellors;
    const assigned = counsellors.find((c) => c.id === lead.assignedCounsellorId);
    if (!assigned || assigned.status === 'Active') return activeCounsellors;
    return [assigned, ...activeCounsellors];
  }, [activeCounsellors, counsellors, lead]);

  const availableServices = useMemo(() => {
    const enabled = settings.serviceCatalog?.filter((s) => s.enabled).map((s) => s.name);
    return enabled && enabled.length > 0 ? enabled : IMMIGRATION_SERVICES;
  }, [settings.serviceCatalog]);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LeadFormValues>({
    resolver: zodResolver(leadSchema),
    defaultValues: {
      fullName: '',
      email: '',
      phone: '',
      currentCity: '',
      age: '',
      experienceLevel: '',
      highestQualification: '',
      interestedDestination: 'Canada',
      interestedVisaType: 'Skilled Worker (PR)',
      serviceCategory: settings.application.defaultServiceCategory,
      serviceSubcategory: '',
      serviceDetails: {},
      source: 'Website',
      referralName: '',
      partnerAgencyName: '',
      assignedCounsellorId: 'UNASSIGNED',
      stage: 'New',
      status: 'New',
      nextFollowUpAt: '',
      nextFollowUpTime: '10:00',
      lostReason: '',
      lostReasonNotes: '',
      createdDate: '',
      lastContactDate: '',
      negotiationNotes: '',
      notes: '',
    },
  });

  const watchedPhone = useWatch({ control, name: 'phone' });
  const watchedStage = useWatch({ control, name: 'stage' });
  const watchedLostReason = useWatch({ control, name: 'lostReason' });
  const watchedSource = useWatch({ control, name: 'source' });
  const watchedServiceCategory = useWatch({ control, name: 'serviceCategory' });
  const watchedSubcategory = useWatch({ control, name: 'serviceSubcategory' });
  const watchedServiceDetails = useWatch({ control, name: 'serviceDetails' });

  const duplicateLead = useMemo(
    () => findDuplicateLeadByPhone(watchedPhone ?? '', leads, lead?.id),
    [watchedPhone, leads, lead?.id]
  );

  const isDuplicateCollision =
    Boolean(duplicateLead) &&
    (!lead || normalizePhoneNumber(watchedPhone ?? '') !== normalizePhoneNumber(lead.phone));

  useEffect(() => {
    if (!open) return;
    if (lead) {
      reset({
        fullName: lead.fullName,
        email: lead.email ?? '',
        phone: lead.phone,
        currentCity: lead.currentCity ?? '',
        age: lead.age !== undefined ? String(lead.age) : '',
        experienceLevel: lead.experienceLevel ?? '',
        highestQualification: lead.highestQualification ?? '',
        interestedDestination: lead.interestedDestination,
        interestedVisaType: lead.interestedVisaType,
        serviceCategory: lead.serviceCategory ?? settings.application.defaultServiceCategory,
        serviceSubcategory: lead.serviceSubcategory ?? '',
        serviceDetails: (lead.serviceDetails ?? {}) as Record<string, string | undefined>,
        source: lead.source ?? '',
        referralName: lead.referralName ?? '',
        partnerAgencyName: lead.partnerAgencyName ?? '',
        assignedCounsellorId: lead.assignedCounsellorId || 'UNASSIGNED',
        stage: lead.stage,
        status: lead.status,
        nextFollowUpAt: lead.nextFollowUpAt ?? '',
        nextFollowUpTime: lead.nextFollowUpTime ?? '10:00',
        lostReason: lead.lostReason ?? '',
        lostReasonNotes: lead.lostReasonNotes ?? '',
        createdDate: lead.createdDate ?? '',
        lastContactDate: lead.lastContactDate ?? '',
        negotiationNotes: lead.negotiationNotes ?? '',
        notes: lead.notes ?? '',
      });
    } else {
      const todayStr = new Date().toISOString().slice(0, 10);
      reset({
        fullName: '',
        email: '',
        phone: '',
        currentCity: '',
        age: '',
        experienceLevel: '',
        highestQualification: '',
        interestedDestination: 'Canada',
        interestedVisaType: 'Skilled Worker (PR)',
        serviceCategory: settings.application.defaultServiceCategory,
        serviceSubcategory: '',
        serviceDetails: {},
        source: 'Website',
        referralName: '',
        partnerAgencyName: '',
        assignedCounsellorId:
          !permissions.canAssignLeads && currentCounsellor
            ? currentCounsellor.id
            : activeCounsellors[0]?.id ?? 'UNASSIGNED',
        stage: 'New',
        status: 'New',
        nextFollowUpAt: todayStr,
        nextFollowUpTime: '10:00',
        lostReason: '',
        lostReasonNotes: '',
        createdDate: todayStr,
        lastContactDate: '',
        negotiationNotes: '',
        notes: '',
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, lead?.id, reset]);

  const onSubmit = async (values: LeadFormValues) => {
    const dup = findDuplicateLeadByPhone(values.phone, leads, lead?.id);
    if (dup && (!lead || normalizePhoneNumber(values.phone) !== normalizePhoneNumber(lead.phone))) {
      setError('phone', {
        type: 'manual',
        message: `Phone number already belongs to "${dup.fullName}" (${dup.phone}).`,
      });
      return;
    }

    const parsedAge = values.age?.trim() ? Number(values.age.trim()) : undefined;
    const normalizedSource = (values.source?.trim() || undefined) as LeadSource | undefined;
    const isLostUpdate = isEditing && values.stage === 'Lost' && lead?.stage !== 'Lost';
    const payload = {
      fullName: values.fullName.trim(),
      email: values.email?.trim() ?? '',
      phone: values.phone.trim(),
      currentCity: values.currentCity?.trim() ?? '',
      interestedDestination: values.interestedDestination.trim(),
      interestedVisaType: values.interestedVisaType.trim(),
      age:
        parsedAge !== undefined && !Number.isNaN(parsedAge) && parsedAge >= 16 && parsedAge <= 100
          ? Math.round(parsedAge)
          : undefined,
      experienceLevel: values.experienceLevel?.trim() || undefined,
      highestQualification: values.highestQualification?.trim() || undefined,
      serviceCategory: values.serviceCategory as ImmigrationServiceCategory | undefined,
      serviceSubcategory: values.serviceSubcategory?.trim() || undefined,
      serviceDetails: (values.serviceDetails ?? {}) as ServiceSpecificDetails,
      source: normalizedSource,
      referralName:
        normalizedSource === 'Referral' ? values.referralName?.trim() || undefined : undefined,
      partnerAgencyName:
        normalizedSource === 'Partner Agency'
          ? values.partnerAgencyName?.trim() || undefined
          : undefined,
      assignedCounsellorId:
        values.assignedCounsellorId === 'UNASSIGNED'
          ? ''
          : values.assignedCounsellorId ?? '',
      stage: isLostUpdate ? lead!.stage : values.stage,
      status: values.status ?? lead?.status ?? 'New',
      nextFollowUpAt:
        values.stage === 'Converted' || values.stage === 'Lost'
          ? undefined
          : values.nextFollowUpAt?.trim() || undefined,
      nextFollowUpTime:
        values.stage === 'Converted' || values.stage === 'Lost'
          ? undefined
          : values.nextFollowUpTime?.trim() || undefined,
      createdDate: values.createdDate?.trim() ?? '',
      lastContactDate: values.lastContactDate?.trim() || undefined,
      negotiationNotes: values.negotiationNotes?.trim() || undefined,
      notes: values.notes?.trim() ?? '',
    };

    try {
      if (lead) {
        await updateLead(lead.id, payload);
        if (isLostUpdate && values.lostReason) {
          await markLeadAsLost(
            lead.id,
            values.lostReason as LostReason,
            values.lostReasonNotes
          );
        }
        onSaved(`Updated lead "${values.fullName}".`);
      } else {
        await addLead(payload);
        onSaved(`Added new lead "${values.fullName}".`);
      }
      onOpenChange(false);
    } catch (err) {
      onSaved(err instanceof Error ? err.message : 'Unable to save lead.');
    }
  };

  // New leads allow active stages; editing allows moving across active non-terminal stages or Lost (with reason)
  const allowedFormStages: LeadStage[] = lead
    ? [
        lead.stage,
        ...ALLOWED_STAGE_TRANSITIONS[lead.stage].filter((s) => s !== 'Converted'),
      ]
    : ['New', 'Contacted', 'Interested', 'Documents Pending', 'Payment Pending'];
  const editableStages = LEAD_STAGES.filter((s) => allowedFormStages.includes(s.id));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEditing ? 'Edit Lead Details' : 'Add New Lead'}</DialogTitle>
          <DialogDescription>
            {isEditing
              ? 'Update prospect information, pipeline stage, service requirements, or employee assignment.'
              : 'Enter lead contact information, background qualifications, and service enquiry details.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Full Name" htmlFor="lead-name" required error={errors.fullName?.message}>
              <Input id="lead-name" placeholder="Full name" {...register('fullName')} />
            </FormField>

            <FormField label="Email" htmlFor="lead-email" error={errors.email?.message}>
              <Input
                id="lead-email"
                type="email"
                placeholder="name@company.com"
                {...register('email')}
              />
            </FormField>

            <FormField label="Phone Number" htmlFor="lead-phone" required error={errors.phone?.message}>
              <Input id="lead-phone" placeholder="Phone number" {...register('phone')} />
              {duplicateLead && (
                <div className="mt-1.5 rounded-lg border border-amber-300 bg-amber-50/90 p-2.5 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="font-semibold">Duplicate phone number detected</p>
                      <p>
                        Existing lead: <strong>{duplicateLead.fullName}</strong> ({duplicateLead.phone})
                        {' · '}Assigned to{' '}
                        <strong>{getCounsellorName(duplicateLead.assignedCounsellorId)}</strong>
                      </p>
                      {onOpenExistingLead && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="mt-1 h-7 border-amber-300 bg-white text-xs dark:border-amber-700 dark:bg-slate-900"
                          onClick={() => {
                            onOpenChange(false);
                            onOpenExistingLead(duplicateLead);
                          }}
                        >
                          <ExternalLink className="h-3 w-3" />
                          Open Existing Lead
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </FormField>

            <FormField label="Current City" htmlFor="lead-current-city" error={errors.currentCity?.message}>
              <Input id="lead-current-city" placeholder="Current city" {...register('currentCity')} />
            </FormField>

            <FormField
              label="Interested Destination"
              required
              error={errors.interestedDestination?.message}
            >
              <Controller
                control={control}
                name="interestedDestination"
                render={({ field }) => (
                  <CountrySelect
                    value={field.value}
                    onChange={field.onChange}
                    placeholder="Select destination country"
                    ariaLabel="Interested Destination"
                    extraOptions={settings.application.defaultVisaDestinations}
                  />
                )}
              />
            </FormField>

            <FormField
              label="Visa Category"
              required
              error={errors.interestedVisaType?.message}
            >
              <Controller
                control={control}
                name="interestedVisaType"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select visa category" />
                    </SelectTrigger>
                    <SelectContent>
                      {VISA_TYPES.map((visa) => (
                        <SelectItem key={visa} value={visa}>
                          {visa}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>

            <FormField label="Service Category">
              <Controller
                control={control}
                name="serviceCategory"
                render={({ field }) => (
                  <Select
                    value={field.value ?? settings.application.defaultServiceCategory}
                    onValueChange={(nextVal) => {
                      field.onChange(nextVal);
                      setValue('serviceSubcategory', '');
                    }}
                  >
                    <SelectTrigger aria-label="Service Category">
                      <SelectValue placeholder="Select service" />
                    </SelectTrigger>
                    <SelectContent>
                      {availableServices.map((svc) => (
                        <SelectItem key={svc} value={svc}>
                          {svc}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>

            <FormField label="Applicant Age" htmlFor="lead-age">
              <Input
                id="lead-age"
                type="number"
                min={16}
                max={95}
                placeholder="e.g. 27"
                {...register('age')}
              />
            </FormField>

            <FormField label="Work Experience">
              <Controller
                control={control}
                name="experienceLevel"
                render={({ field }) => (
                  <Select
                    value={field.value || '__NONE__'}
                    onValueChange={(v) => field.onChange(v === '__NONE__' ? '' : v)}
                  >
                    <SelectTrigger aria-label="Work Experience">
                      <SelectValue placeholder="Select experience" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__NONE__">Not specified</SelectItem>
                      {EXPERIENCE_LEVELS.map((exp) => (
                        <SelectItem key={exp} value={exp}>
                          {exp}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>

            <FormField label="Highest Qualification">
              <Controller
                control={control}
                name="highestQualification"
                render={({ field }) => (
                  <Select
                    value={field.value || '__NONE__'}
                    onValueChange={(v) => field.onChange(v === '__NONE__' ? '' : v)}
                  >
                    <SelectTrigger aria-label="Highest Qualification">
                      <SelectValue placeholder="Select qualification" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__NONE__">Not specified</SelectItem>
                      {QUALIFICATION_LEVELS.map((qual) => (
                        <SelectItem key={qual} value={qual}>
                          {qual}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>

            <FormField label="Lead Source" error={errors.source?.message}>
              <Controller
                control={control}
                name="source"
                render={({ field }) => (
                  <Select
                    value={field.value || '__NONE__'}
                    onValueChange={(v) => {
                      const next = v === '__NONE__' ? '' : v;
                      field.onChange(next);
                      if (next !== 'Referral') setValue('referralName', '');
                      if (next !== 'Partner Agency') setValue('partnerAgencyName', '');
                    }}
                  >
                    <SelectTrigger aria-label="Lead Source">
                      <SelectValue placeholder="Select source" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__NONE__">Not specified</SelectItem>
                      {LEAD_SOURCES.map((source) => (
                        <SelectItem key={source} value={source}>
                          {source}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>

            {watchedSource === 'Referral' && (
              <FormField
                label="Referral Person Name"
                htmlFor="lead-referral-name"
                error={errors.referralName?.message}
              >
                <Input
                  id="lead-referral-name"
                  placeholder="Enter referral person's name"
                  {...register('referralName')}
                />
              </FormField>
            )}

            {watchedSource === 'Partner Agency' && (
              <FormField
                label="Partner Agency Name"
                htmlFor="lead-partner-agency-name"
                error={errors.partnerAgencyName?.message}
              >
                <Input
                  id="lead-partner-agency-name"
                  placeholder="Enter partner agency name"
                  {...register('partnerAgencyName')}
                />
              </FormField>
            )}

            <FormField
              label="Assigned Employee"
              required
              error={errors.assignedCounsellorId?.message}
            >
              {permissions.canAssignLeads ? (
                <>
                  <Controller
                    control={control}
                    name="assignedCounsellorId"
                    render={({ field }) => (
                      <Select value={field.value ?? 'UNASSIGNED'} onValueChange={field.onChange}>
                        <SelectTrigger aria-label="Assigned Employee">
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
                  {activeCounsellors.length === 0 && (
                    <p className="text-[11px] text-amber-700 dark:text-amber-400">
                      No active employees available.{' '}
                      {permissions.canManageCounsellors && (
                        <>
                          <Link
                            href="/employees"
                            onClick={() => onOpenChange(false)}
                            className="font-medium underline hover:text-amber-900 dark:hover:text-amber-200"
                          >
                            Add an employee
                          </Link>{' '}
                          or{' '}
                        </>
                      )}
                      leave unassigned.
                    </p>
                  )}
                </>
              ) : (
                <div className="flex h-9 items-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
                  {currentCounsellor?.name ?? 'Assigned Employee'} (Locked to your account)
                </div>
              )}
            </FormField>

            <FormField label="Lead Stage" required error={errors.stage?.message}>
              <Controller
                control={control}
                name="stage"
                render={({ field }) => (
                  <Select
                    value={field.value ?? 'New'}
                    onValueChange={field.onChange}
                    disabled={editableStages.length <= 1}
                  >
                    <SelectTrigger aria-label="Lead Stage">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {editableStages.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>

            {watchedStage !== 'Converted' && watchedStage !== 'Lost' && (
              <>
                <FormField
                  label="Next Follow-up Date"
                  htmlFor="lead-next-fu-date"
                  required
                  error={errors.nextFollowUpAt?.message}
                >
                  <Input id="lead-next-fu-date" type="date" {...register('nextFollowUpAt')} />
                </FormField>

                <FormField
                  label="Next Follow-up Time"
                  htmlFor="lead-next-fu-time"
                  required
                  error={errors.nextFollowUpTime?.message}
                >
                  <Input id="lead-next-fu-time" type="time" {...register('nextFollowUpTime')} />
                </FormField>
              </>
            )}

            {watchedStage === 'Lost' && (
              <>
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
                  label={watchedLostReason === 'Other' ? 'Lost Explanation' : 'Lost Details (Optional)'}
                  htmlFor="lead-lost-notes"
                  required={watchedLostReason === 'Other'}
                  error={errors.lostReasonNotes?.message}
                >
                  <Input
                    id="lead-lost-notes"
                    placeholder="Reason details..."
                    {...register('lostReasonNotes')}
                  />
                </FormField>
              </>
            )}

            <FormField label="Lead Status" error={errors.status?.message}>
              <Controller
                control={control}
                name="status"
                render={({ field }) => (
                  <Select value={field.value ?? 'New'} onValueChange={field.onChange}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select status" />
                    </SelectTrigger>
                    <SelectContent>
                      {LEAD_STATUSES.map((status) => (
                        <SelectItem key={status} value={status}>
                          {formatLeadStatusLabel(status)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>

            <FormField
              label="Created Date"
              htmlFor="lead-date"
              error={errors.createdDate?.message}
            >
              <Input id="lead-date" type="date" {...register('createdDate')} />
            </FormField>

            <FormField
              label="Last Contact Date"
              htmlFor="lead-last-contact"
              error={errors.lastContactDate?.message}
            >
              <Input id="lead-last-contact" type="date" {...register('lastContactDate')} />
            </FormField>
          </div>

          <ServiceSpecificSection
            serviceCategory={watchedServiceCategory}
            serviceSubcategory={watchedSubcategory}
            onSubcategoryChange={(val) => setValue('serviceSubcategory', val)}
            details={(watchedServiceDetails ?? {}) as ServiceSpecificDetails}
            onDetailsChange={(next) =>
              setValue('serviceDetails', next as Record<string, string | undefined>, {
                shouldDirty: true,
              })
            }
            serviceCatalog={settings.serviceCatalog}
          />

          <FormField
            label="Negotiation Notes"
            htmlFor="lead-neg-notes"
            error={errors.negotiationNotes?.message}
          >
            <Textarea
              id="lead-neg-notes"
              placeholder="Services discussed, fee expectations, visa requirements, or service agreement details..."
              {...register('negotiationNotes')}
            />
          </FormField>

          <FormField label="General Notes" htmlFor="lead-notes" error={errors.notes?.message}>
            <Textarea
              id="lead-notes"
              placeholder="Eligibility summary, test scores, or initial enquiry notes..."
              {...register('notes')}
            />
          </FormField>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting || isDuplicateCollision}>
              {isEditing ? 'Save Changes' : 'Create Lead'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
