'use client';

import React, { useEffect, useMemo } from 'react';
import Link from 'next/link';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type {
  Customer,
  CustomerStatus,
  ImmigrationServiceCategory,
  ServiceSpecificDetails,
} from '@/types';
import {
  CUSTOMER_STATUSES,
  EXPERIENCE_LEVELS,
  IMMIGRATION_SERVICES,
  QUALIFICATION_LEVELS,
  VISA_TYPES,
} from '@/lib/constants';
import { useCRM } from '@/context/crm-context';
import { useIsClient } from '@/lib/hooks';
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

const customerSchema = z.object({
  customerCode: z.string().trim().optional(),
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
  dateOfBirth: z.string().optional(),
  age: z.string().optional(),
  experienceLevel: z.string().optional(),
  highestQualification: z.string().optional(),
  nationality: z.string().trim().optional(),
  passportNumber: z.string().trim().optional(),
  currentCity: z.string().trim().optional(),
  interestedDestination: z.string().trim().min(2, 'Destination is required'),
  visaCategory: z.string().trim().min(2, 'Visa category is required'),
  serviceCategory: z.string().optional(),
  serviceSubcategory: z.string().optional(),
  serviceDetails: z.record(z.string(), z.string().optional()).optional(),
  journeyStep: z.string().optional(),
  assignedCounsellorId: z.string().optional(),
  status: z.enum(CUSTOMER_STATUSES as [CustomerStatus, ...CustomerStatus[]]).optional(),
  notes: z.string().optional(),
});

type CustomerFormValues = z.infer<typeof customerSchema>;

function maskPassportValue(raw: string): string {
  const cleaned = raw.trim();
  if (!cleaned) return '';
  if (cleaned.startsWith('****')) return cleaned;
  const tail = cleaned.slice(-4);
  return `****${tail}`;
}

interface CustomerFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customer?: Customer | null;
  onSaved: (message: string) => void;
}

export function CustomerFormDialog({
  open,
  onOpenChange,
  customer,
  onSaved,
}: CustomerFormDialogProps) {
  const {
    counsellors,
    customers,
    settings,
    permissions,
    currentCounsellor,
    addCustomer,
    updateCustomer,
  } = useCRM();
  const isEditing = Boolean(customer);

  const activeCounsellors = useMemo(
    () => counsellors.filter((c) => c.status === 'Active'),
    [counsellors]
  );

  // Preserve an existing customer's assigned counsellor in the dropdown even if they later became Inactive/On Leave
  const selectableCounsellors = useMemo(() => {
    if (!customer?.assignedCounsellorId) return activeCounsellors;
    const assigned = counsellors.find((c) => c.id === customer.assignedCounsellorId);
    if (!assigned || assigned.status === 'Active') return activeCounsellors;
    return [assigned, ...activeCounsellors];
  }, [activeCounsellors, counsellors, customer]);

  const availableServices = useMemo(() => {
    const enabled = settings.serviceCatalog?.filter((s) => s.enabled).map((s) => s.name);
    return enabled && enabled.length > 0 ? enabled : IMMIGRATION_SERVICES;
  }, [settings.serviceCatalog]);

  const isClient = useIsClient();
  const nextClientCodePreview = useMemo(() => {
    if (!isClient) return '';
    const year = new Date().getFullYear();
    const prefix = `Thani-${year}-`;
    let maxSeq = 0;
    for (const c of customers) {
      if (c.customerCode.startsWith(prefix)) {
        const num = Number(c.customerCode.slice(prefix.length));
        if (!Number.isNaN(num) && num > maxSeq) maxSeq = num;
      }
    }
    return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`;
  }, [isClient, customers]);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<CustomerFormValues>({
    resolver: zodResolver(customerSchema),
    defaultValues: {
      customerCode: '',
      fullName: '',
      email: '',
      phone: '',
      dateOfBirth: '',
      age: '',
      experienceLevel: '',
      highestQualification: '',
      nationality: '',
      passportNumber: '',
      currentCity: '',
      interestedDestination: 'Canada',
      visaCategory: 'Skilled Worker (PR)',
      serviceCategory: settings.application.defaultServiceCategory,
      serviceSubcategory: '',
      serviceDetails: {},
      journeyStep:
        settings.immigrationJourney.find((s) => s.enabled)?.title ??
        'Counselling and Consultation',
      assignedCounsellorId: 'UNASSIGNED',
      status: 'Active',
      notes: '',
    },
  });

  const watchedServiceCategory = useWatch({ control, name: 'serviceCategory' });
  const watchedSubcategory = useWatch({ control, name: 'serviceSubcategory' });
  const watchedServiceDetails = useWatch({ control, name: 'serviceDetails' });

  useEffect(() => {
    if (!open) return;
    if (customer) {
      reset({
        customerCode: customer.customerCode,
        fullName: customer.fullName,
        email: customer.email,
        phone: customer.phone,
        dateOfBirth: customer.dateOfBirth,
        age: customer.age !== undefined ? String(customer.age) : '',
        experienceLevel: customer.experienceLevel ?? '',
        highestQualification: customer.highestQualification ?? '',
        nationality: customer.nationality ?? '',
        passportNumber: customer.passportNumber ?? '',
        currentCity: customer.currentCity ?? '',
        interestedDestination: customer.interestedDestination,
        visaCategory: customer.visaCategory,
        serviceCategory: customer.serviceCategory ?? settings.application.defaultServiceCategory,
        serviceSubcategory: customer.serviceSubcategory ?? '',
        serviceDetails: (customer.serviceDetails ?? {}) as Record<string, string | undefined>,
        journeyStep:
          customer.journeyStep ??
          settings.immigrationJourney.find((s) => s.enabled)?.title ??
          'Counselling and Consultation',
        assignedCounsellorId: customer.assignedCounsellorId || 'UNASSIGNED',
        status: customer.status,
        notes: customer.notes,
      });
    } else {
      reset({
        customerCode: '',
        fullName: '',
        email: '',
        phone: '',
        dateOfBirth: '',
        age: '',
        experienceLevel: '',
        highestQualification: '',
        nationality: '',
        passportNumber: '',
        currentCity: '',
        interestedDestination: 'Canada',
        visaCategory: 'Skilled Worker (PR)',
        serviceCategory: settings.application.defaultServiceCategory,
        serviceSubcategory: '',
        serviceDetails: {},
        journeyStep:
          settings.immigrationJourney.find((s) => s.enabled)?.title ??
          'Counselling and Consultation',
        assignedCounsellorId:
          permissions.isCounsellor && currentCounsellor
            ? currentCounsellor.id
            : 'UNASSIGNED',
        status: 'Active',
        notes: '',
      });
    }
    // Only initialize form values when dialog opens or target customer changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, customer?.id, reset]);

  const onSubmit = async (values: CustomerFormValues) => {
    const rawPassport = values.passportNumber?.trim() ?? '';
    const passportValue = settings.application.requirePassportMasking
      ? maskPassportValue(rawPassport)
      : rawPassport;
    const parsedAge = values.age?.trim() ? Number(values.age.trim()) : undefined;

    const payload = {
      customerCode: values.customerCode?.trim() || undefined,
      fullName: values.fullName.trim(),
      email: values.email?.trim() ?? '',
      phone: values.phone.trim(),
      dateOfBirth: values.dateOfBirth?.trim() ?? '',
      age:
        parsedAge !== undefined && !Number.isNaN(parsedAge) && parsedAge >= 16 && parsedAge <= 100
          ? Math.round(parsedAge)
          : undefined,
      experienceLevel: values.experienceLevel?.trim() || undefined,
      highestQualification: values.highestQualification?.trim() || undefined,
      nationality: values.nationality?.trim() ?? '',
      passportNumber: passportValue,
      currentCity: values.currentCity?.trim() ?? '',
      interestedDestination: values.interestedDestination.trim(),
      visaCategory: values.visaCategory.trim(),
      serviceCategory: values.serviceCategory as ImmigrationServiceCategory | undefined,
      serviceSubcategory: values.serviceSubcategory?.trim() || undefined,
      serviceDetails: (values.serviceDetails ?? {}) as ServiceSpecificDetails,
      journeyStep: values.journeyStep?.trim() || undefined,
      assignedCounsellorId:
        values.assignedCounsellorId === 'UNASSIGNED'
          ? ''
          : values.assignedCounsellorId ?? '',
      status: values.status ?? customer?.status ?? 'Active',
      notes: values.notes?.trim() ?? '',
    };

    try {
      if (customer) {
        await updateCustomer(customer.id, payload);
        onSaved(`Updated client profile for "${values.fullName}".`);
      } else {
        const created = await addCustomer(payload);
        onSaved(`Registered client "${created.fullName}" (${created.customerCode}).`);
      }
      onOpenChange(false);
    } catch (err) {
      onSaved(err instanceof Error ? err.message : 'Unable to save client.');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? 'Edit Client Profile' : 'Add Client'}
          </DialogTitle>
          <DialogDescription>
            Enter client details. Passport numbers are automatically masked when passport masking
            is enabled in Settings.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Client ID" htmlFor="cust-code" error={errors.customerCode?.message}>
              <Input
                id="cust-code"
                value={
                  isEditing
                    ? customer?.customerCode ?? ''
                    : nextClientCodePreview
                      ? `Auto-generated (${nextClientCodePreview})`
                      : 'Auto-generated on save'
                }
                readOnly
                disabled
                aria-label="Client ID"
                className="bg-slate-50 font-mono text-xs text-slate-600 dark:bg-slate-900 dark:text-slate-300"
              />
            </FormField>

            <FormField label="Full Name" htmlFor="cust-name" required error={errors.fullName?.message}>
              <Input id="cust-name" placeholder="Full name" {...register('fullName')} />
            </FormField>

            <FormField label="Email" htmlFor="cust-email" error={errors.email?.message}>
              <Input
                id="cust-email"
                type="email"
                placeholder="client@company.com"
                {...register('email')}
              />
            </FormField>

            <FormField label="Phone" htmlFor="cust-phone" required error={errors.phone?.message}>
              <Input id="cust-phone" placeholder="Phone number" {...register('phone')} />
            </FormField>

            <FormField
              label="Date of Birth"
              htmlFor="cust-dob"
              error={errors.dateOfBirth?.message}
            >
              <Input id="cust-dob" type="date" {...register('dateOfBirth')} />
            </FormField>

            <FormField
              label="Nationality"
              htmlFor="cust-nationality"
              error={errors.nationality?.message}
            >
              <Input id="cust-nationality" placeholder="Nationality" {...register('nationality')} />
            </FormField>

            <FormField
              label="Passport Number"
              htmlFor="cust-passport"
              error={errors.passportNumber?.message}
            >
              <Input
                id="cust-passport"
                placeholder="Last 4 digits or passport number"
                {...register('passportNumber')}
              />
            </FormField>

            <FormField
              label="Current City"
              htmlFor="cust-current-city"
              error={errors.currentCity?.message}
            >
              <Input id="cust-current-city" placeholder="Current city" {...register('currentCity')} />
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

            <FormField label="Visa Category" required error={errors.visaCategory?.message}>
              <Controller
                control={control}
                name="visaCategory"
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
                      <SelectValue placeholder="Select service category" />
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

            <FormField label="Client Age" htmlFor="cust-age">
              <Input
                id="cust-age"
                type="number"
                min={16}
                max={95}
                placeholder="e.g. 29"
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

            <FormField label="Service Journey Step">
              <Controller
                control={control}
                name="journeyStep"
                render={({ field }) => (
                  <Select
                    value={
                      field.value ??
                      settings.immigrationJourney.find((s) => s.enabled)?.title ??
                      'Counselling and Consultation'
                    }
                    onValueChange={field.onChange}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select journey step" />
                    </SelectTrigger>
                    <SelectContent>
                      {settings.immigrationJourney
                        .filter((s) => s.enabled)
                        .map((step) => (
                          <SelectItem key={step.id} value={step.title}>
                            {step.order}. {step.title}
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
              {permissions.canReassignRecords ? (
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
                      <Link
                        href="/employees"
                        onClick={() => onOpenChange(false)}
                        className="font-medium underline hover:text-amber-900 dark:hover:text-amber-200"
                      >
                        Add or activate an employee
                      </Link>{' '}
                      or leave unassigned.
                    </p>
                  )}
                </>
              ) : (
                <div className="flex h-9 items-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
                  {currentCounsellor?.name ?? 'Assigned Employee'} (Locked to your account)
                </div>
              )}
            </FormField>

            <FormField label="Client Status" error={errors.status?.message}>
              <Controller
                control={control}
                name="status"
                render={({ field }) => (
                  <Select value={field.value ?? 'Active'} onValueChange={field.onChange}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select status" />
                    </SelectTrigger>
                    <SelectContent>
                      {CUSTOMER_STATUSES.map((s) => (
                        <SelectItem key={s} value={s}>
                          {s}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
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

          <FormField label="Case Notes" htmlFor="cust-notes" error={errors.notes?.message}>
            <Textarea
              id="cust-notes"
              placeholder="Background notes, priority dates, or family dependents..."
              {...register('notes')}
            />
          </FormField>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isEditing ? 'Save Changes' : 'Add Client'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
