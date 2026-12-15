'use client';

import React, { useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useForm, Controller, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type {
  ImmigrationServiceCategory,
  Lead,
  LeadSource,
  LeadStage,
  LeadStatus,
  ServiceSpecificDetails,
} from '@/types';
import {
  ALLOWED_STAGE_TRANSITIONS,
  EXPERIENCE_LEVELS,
  IMMIGRATION_SERVICES,
  LEAD_SOURCES,
  LEAD_STAGES,
  LEAD_STATUSES,
  QUALIFICATION_LEVELS,
  VISA_TYPES,
  formatLeadStatusLabel,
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
import { CountrySelect } from '@/components/shared/country-select';
import { ServiceSpecificSection } from '@/components/shared/service-specific-fields';

const leadSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required'),
  email: z
    .string()
    .trim()
    .refine(
      (val) => !val || z.string().email().safeParse(val).success,
      'Enter a valid email address'
    )
    .optional(),
  phone: z.string().trim().min(6, 'Phone number is required'),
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
  assignedCounsellorId: z.string().optional(),
  stage: z.enum(['New', 'Negotiation', 'Follow-up', 'Won', 'Lost']).optional(),
  status: z.enum(LEAD_STATUSES as [LeadStatus, ...LeadStatus[]]).optional(),
  createdDate: z.string().optional(),
  lastContactDate: z.string().optional(),
  negotiationNotes: z.string().optional(),
  notes: z.string().optional(),
});

type LeadFormValues = z.infer<typeof leadSchema>;

interface LeadFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lead?: Lead | null;
  onSaved: (message: string) => void;
}

export function LeadFormDialog({
  open,
  onOpenChange,
  lead,
  onSaved,
}: LeadFormDialogProps) {
  const { counsellors, settings, permissions, currentCounsellor, addLead, updateLead } =
    useCRM();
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
      createdDate: '',
      lastContactDate: '',
      negotiationNotes: '',
      notes: '',
    },
  });

  const watchedSource = useWatch({ control, name: 'source' });
  const watchedServiceCategory = useWatch({ control, name: 'serviceCategory' });
  const watchedSubcategory = useWatch({ control, name: 'serviceSubcategory' });
  const watchedServiceDetails = useWatch({ control, name: 'serviceDetails' });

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
        createdDate: lead.createdDate ?? '',
        lastContactDate: lead.lastContactDate ?? '',
        negotiationNotes: lead.negotiationNotes ?? '',
        notes: lead.notes ?? '',
      });
    } else {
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
            : 'UNASSIGNED',
        stage: 'New',
        status: 'New',
        createdDate: new Date().toISOString().slice(0, 10),
        lastContactDate: '',
        negotiationNotes: '',
        notes: '',
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, lead?.id, reset]);

  const onSubmit = async (values: LeadFormValues) => {
    const parsedAge = values.age?.trim() ? Number(values.age.trim()) : undefined;
    const normalizedSource = (values.source?.trim() || undefined) as LeadSource | undefined;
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
      stage: values.stage ?? lead?.stage ?? 'New',
      status: values.status ?? lead?.status ?? 'New',
      createdDate: values.createdDate?.trim() ?? '',
      lastContactDate: values.lastContactDate?.trim() || undefined,
      negotiationNotes: values.negotiationNotes?.trim() || undefined,
      notes: values.notes?.trim() ?? '',
    };

    try {
      if (lead) {
        await updateLead(lead.id, payload);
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

  // New leads start in New Leads; editing allows moving across active non-terminal stages
  const allowedFormStages: LeadStage[] = lead
    ? [
        lead.stage,
        ...ALLOWED_STAGE_TRANSITIONS[lead.stage].filter(
          (s) => s !== 'Won' && s !== 'Lost'
        ),
      ]
    : ['New'];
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

            <FormField label="Pipeline Stage" error={errors.stage?.message}>
              <Controller
                control={control}
                name="stage"
                render={({ field }) => (
                  <Select
                    value={field.value ?? 'New'}
                    onValueChange={field.onChange}
                    disabled={!isEditing || editableStages.length <= 1}
                  >
                    <SelectTrigger>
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
            <Button type="submit" disabled={isSubmitting}>
              {isEditing ? 'Save Changes' : 'Create Lead'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
