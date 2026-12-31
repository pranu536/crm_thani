'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle } from 'lucide-react';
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
  VISA_TYPES,
} from '@/lib/constants';
import {
  DEFAULT_PHONE_COUNTRY,
  detectPhoneCountry,
  toE164PhoneNumber,
  validateInternationalPhone,
  type CountryCode,
} from '@/lib/phone';
import {
  findCrossEntityContactDuplicates,
  isValidDateOfBirth,
  isValidOptionalAge,
  isValidOptionalCity,
  isValidOptionalEmail,
  isValidOptionalNationality,
  isValidOptionalTextNoWhitespaceOnly,
  isValidPersonName,
  normalizeEmail,
  normalizePhoneNumber,
  toLocalDateISO,
  validateClientPassport,
} from '@/lib/followup-analytics';
import {
  checkRemoteContactDuplicate,
  formatContactDuplicateError,
  type RemoteContactDuplicateMatch,
} from '@/lib/contact-duplicate-rpc';
import { createClient } from '@/lib/supabase/client';
import {
  DuplicateContactAlert,
  DuplicateSummaryBanner,
  type DuplicateSummaryEntry,
} from '@/components/shared/duplicate-contact-alert';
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
import { InternationalPhoneInput } from '@/components/shared/international-phone-input';
import {
  HighestQualificationField,
  shouldStartInCustomQualificationMode,
  validateAndNormalizeQualification,
} from '@/components/shared/highest-qualification-field';
import { CountrySelect } from '@/components/shared/country-select';
import { ServiceSpecificSection } from '@/components/shared/service-specific-fields';

function buildCustomerSchema(
  existingCustomer?: Customer | null,
  selectedPhoneCountry: CountryCode = DEFAULT_PHONE_COUNTRY
) {
  return z
    .object({
      customerCode: z.string().trim().optional(),
      fullName: z.string().trim().min(2, 'Full name is required'),
      email: z
        .string()
        .trim()
        .refine(isValidOptionalEmail, 'Enter a valid email address')
        .optional(),
      phone: z.string().superRefine((val, ctx) => {
        const phoneErr = validateInternationalPhone(val, selectedPhoneCountry);
        if (phoneErr) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: phoneErr,
          });
        }
      }),
      dateOfBirth: z.string().optional(),
      age: z.string().optional(),
      experienceLevel: z.string().optional(),
      highestQualification: z.string().optional(),
      nationality: z.string().optional(),
      passportNumber: z.string().optional(),
      currentCity: z.string().optional(),
      interestedDestination: z.string().trim().min(2, 'Destination is required'),
      visaCategory: z.string().trim().min(2, 'Visa category is required'),
      serviceCategory: z.string().optional(),
      serviceSubcategory: z.string().optional(),
      serviceDetails: z.record(z.string(), z.string().optional()).optional(),
      journeyStep: z.string().optional(),
      assignedCounsellorId: z.string().optional(),
      status: z
        .string()
        .optional()
        .refine(
          (v) => !v || CUSTOMER_STATUSES.includes(v as CustomerStatus),
          'Select a valid client status'
        ),
      notes: z.string().optional(),
    })
    .superRefine((data, ctx) => {
      if (!isValidPersonName(data.fullName)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            'Full name may contain only letters, spaces, hyphens (-), and apostrophes (\').',
          path: ['fullName'],
        });
      }

      if (data.currentCity !== undefined && data.currentCity !== '') {
        if (data.currentCity.trim().length === 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Current city cannot contain only spaces.',
            path: ['currentCity'],
          });
        } else if (!isValidOptionalCity(data.currentCity)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message:
              'Enter a valid city name without numbers or invalid special characters.',
            path: ['currentCity'],
          });
        }
      }

      if (data.nationality !== undefined && data.nationality !== '') {
        if (data.nationality.trim().length === 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Nationality cannot contain only spaces.',
            path: ['nationality'],
          });
        } else if (!isValidOptionalNationality(data.nationality)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Enter a valid nationality without numbers or invalid characters.',
            path: ['nationality'],
          });
        }
      }

      if (data.dateOfBirth?.trim()) {
        if (!isValidDateOfBirth(data.dateOfBirth.trim())) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Enter a valid date of birth from 1900 up to today.',
            path: ['dateOfBirth'],
          });
        }
      }

      if (!isValidOptionalAge(data.age)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Age must be a whole number between 16 and 100.',
          path: ['age'],
        });
      }

      if (!isValidOptionalTextNoWhitespaceOnly(data.highestQualification)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Highest qualification cannot contain only spaces.',
          path: ['highestQualification'],
        });
      }

      const passportError = validateClientPassport(data.passportNumber, data.nationality, {
        existingMaskedPassport: existingCustomer?.passportNumber,
      });
      if (passportError) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: passportError,
          path: ['passportNumber'],
        });
      }

      if (!isValidOptionalTextNoWhitespaceOnly(data.notes)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Case notes cannot contain only spaces.',
          path: ['notes'],
        });
      }
    });
}

type CustomerFormValues = z.infer<ReturnType<typeof buildCustomerSchema>>;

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
  onOpenExistingCustomer?: (customer: Customer) => void;
}

export function CustomerFormDialog({
  open,
  onOpenChange,
  customer,
  onSaved,
  onOpenExistingCustomer,
}: CustomerFormDialogProps) {
  const {
    leads,
    counsellors,
    customers,
    settings,
    permissions,
    currentCounsellor,
    getCounsellorName,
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
  const todayISO = isClient ? toLocalDateISO(new Date()) : undefined;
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

  const formInstanceKey = `${open ? 'open' : 'closed'}:${customer?.id ?? 'new'}`;
  const [phoneCountryState, setPhoneCountryState] = useState<{
    key: string;
    country: CountryCode;
  }>({ key: '', country: DEFAULT_PHONE_COUNTRY });
  const phoneCountry =
    phoneCountryState.key === formInstanceKey
      ? phoneCountryState.country
      : detectPhoneCountry(customer?.phone, DEFAULT_PHONE_COUNTRY);
  const setPhoneCountry = (country: CountryCode) =>
    setPhoneCountryState({ key: formInstanceKey, country });

  const customerSchema = useMemo(
    () => buildCustomerSchema(customer, phoneCountry),
    [customer, phoneCountry]
  );

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    setError,
    clearErrors,
    trigger,
    getValues,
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
      interestedDestination: '',
      visaCategory: '',
      serviceCategory: '',
      serviceSubcategory: '',
      serviceDetails: {},
      journeyStep: '',
      assignedCounsellorId: '',
      status: '',
      notes: '',
    },
  });

  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [customQualState, setCustomQualState] = useState<{
    key: string;
    enabled: boolean;
  }>({ key: '', enabled: false });
  const customQualMode =
    customQualState.key === formInstanceKey
      ? customQualState.enabled
      : shouldStartInCustomQualificationMode(customer?.highestQualification);
  const setCustomQualMode = (enabled: boolean) =>
    setCustomQualState({ key: formInstanceKey, enabled });

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setCustomQualState({ key: '', enabled: false });
      setPhoneCountryState({ key: '', country: DEFAULT_PHONE_COUNTRY });
    }
    onOpenChange(nextOpen);
  };

  const [submitErrorState, setSubmitErrorState] = useState<{
    key: string;
    message: string;
  } | null>(null);
  const [remoteEmailState, setRemoteEmailState] = useState<{
    key: string;
    match: RemoteContactDuplicateMatch | null;
  } | null>(null);
  const [remotePhoneState, setRemotePhoneState] = useState<{
    key: string;
    match: RemoteContactDuplicateMatch | null;
  } | null>(null);
  const [checkedRemoteKey, setCheckedRemoteKey] = useState<string>('');

  const watchedPhone = useWatch({ control, name: 'phone' });
  const watchedEmail = useWatch({ control, name: 'email' });
  const watchedQual = useWatch({ control, name: 'highestQualification' });
  const watchedServiceCategory = useWatch({ control, name: 'serviceCategory' });
  const watchedSubcategory = useWatch({ control, name: 'serviceSubcategory' });
  const watchedServiceDetails = useWatch({ control, name: 'serviceDetails' });

  const localDuplicates = useMemo(
    () =>
      findCrossEntityContactDuplicates(
        { phone: watchedPhone, email: watchedEmail },
        leads,
        customers,
        {
          excludeCustomerId: customer?.id,
          excludeLeadId: customer?.sourceLeadId || undefined,
        }
      ),
    [watchedPhone, watchedEmail, leads, customers, customer?.id, customer?.sourceLeadId]
  );

  const emailCollision = useMemo(() => {
    if (!localDuplicates.emailMatch) return null;
    if (customer && normalizeEmail(watchedEmail) === normalizeEmail(customer.email)) {
      return null;
    }
    return localDuplicates.emailMatch;
  }, [localDuplicates.emailMatch, customer, watchedEmail]);

  const phoneCollision = useMemo(() => {
    if (!localDuplicates.phoneMatch) return null;
    if (
      customer &&
      normalizePhoneNumber(watchedPhone ?? '') === normalizePhoneNumber(customer.phone)
    ) {
      return null;
    }
    return localDuplicates.phoneMatch;
  }, [localDuplicates.phoneMatch, customer, watchedPhone]);

  const currentEmailKey = `${formInstanceKey}:${normalizeEmail(watchedEmail)}`;
  const currentPhoneKey = `${formInstanceKey}:${normalizePhoneNumber(watchedPhone ?? '')}`;
  const currentSubmitKey = `${currentEmailKey}:${normalizePhoneNumber(watchedPhone ?? '')}`;

  const submitError = submitErrorState?.key === currentSubmitKey ? submitErrorState.message : null;
  const remoteEmailMatch =
    remoteEmailState?.key === currentEmailKey ? remoteEmailState.match : null;
  const remotePhoneMatch =
    remotePhoneState?.key === currentPhoneKey ? remotePhoneState.match : null;

  const isDuplicateCollision = Boolean(
    emailCollision || phoneCollision || remoteEmailMatch || remotePhoneMatch
  );

  const normWatchedEmail = normalizeEmail(watchedEmail);
  const normWatchedPhone = normalizePhoneNumber(watchedPhone ?? '');
  const emailChangedForCheck =
    Boolean(normWatchedEmail) &&
    (!customer || normWatchedEmail !== normalizeEmail(customer.email));
  const phoneChangedForCheck =
    normWatchedPhone.length >= 6 &&
    (!customer || normWatchedPhone !== normalizePhoneNumber(customer.phone));
  const queryEmailForRemote = emailChangedForCheck && !emailCollision ? watchedEmail : undefined;
  const queryPhoneForRemote = phoneChangedForCheck && !phoneCollision ? watchedPhone : undefined;
  const currentRemoteCheckKey =
    open && (queryEmailForRemote || queryPhoneForRemote)
      ? `${currentSubmitKey}:${Boolean(queryEmailForRemote)}:${Boolean(queryPhoneForRemote)}`
      : '';
  const isCheckingDuplicates = Boolean(
    currentRemoteCheckKey && checkedRemoteKey !== currentRemoteCheckKey
  );

  // Live cross-RLS check so Employees see duplicate warnings before clicking Save
  useEffect(() => {
    if (!currentRemoteCheckKey) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      void checkRemoteContactDuplicate(supabase, {
        email: queryEmailForRemote,
        phone: queryPhoneForRemote,
        excludeCustomerId: customer?.id,
        excludeLeadId: customer?.sourceLeadId || undefined,
      }).then((res) => {
        if (cancelled) return;
        if (res.emailMatch) {
          setRemoteEmailState({ key: currentEmailKey, match: res.emailMatch });
        }
        if (res.phoneMatch) {
          setRemotePhoneState({ key: currentPhoneKey, match: res.phoneMatch });
        }
        setCheckedRemoteKey(currentRemoteCheckKey);
      });
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    currentRemoteCheckKey,
    queryEmailForRemote,
    queryPhoneForRemote,
    customer,
    supabase,
    currentEmailKey,
    currentPhoneKey,
  ]);

  useEffect(() => {
    if (errors.phone?.type === 'manual') clearErrors('phone');
  }, [watchedPhone, clearErrors, errors.phone?.type]);

  useEffect(() => {
    if (errors.email?.type === 'manual') clearErrors('email');
  }, [watchedEmail, clearErrors, errors.email?.type]);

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
        serviceCategory: customer.serviceCategory ?? '',
        serviceSubcategory: customer.serviceSubcategory ?? '',
        serviceDetails: (customer.serviceDetails ?? {}) as Record<string, string | undefined>,
        journeyStep: customer.journeyStep ?? '',
        assignedCounsellorId: customer.assignedCounsellorId || '',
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
        interestedDestination: '',
        visaCategory: '',
        serviceCategory: '',
        serviceSubcategory: '',
        serviceDetails: {},
        journeyStep: '',
        assignedCounsellorId:
          permissions.isCounsellor && currentCounsellor ? currentCounsellor.id : '',
        status: '',
        notes: '',
      });
    }
    // Only initialize form values when dialog opens or target customer changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, customer?.id, reset]);

  const onSubmit = async (values: CustomerFormValues) => {
    const emailKeyAtSubmit = `${formInstanceKey}:${normalizeEmail(values.email)}`;
    const phoneKeyAtSubmit = `${formInstanceKey}:${normalizePhoneNumber(values.phone)}`;
    const submitKeyAtSubmit = `${emailKeyAtSubmit}:${normalizePhoneNumber(values.phone)}`;
    setSubmitErrorState(null);

    const checkEmail =
      Boolean(normalizeEmail(values.email)) &&
      (!customer || normalizeEmail(values.email) !== normalizeEmail(customer.email));
    const checkPhone =
      !customer ||
      normalizePhoneNumber(values.phone) !== normalizePhoneNumber(customer.phone);

    if (checkEmail || checkPhone) {
      const localCheck = findCrossEntityContactDuplicates(
        {
          email: checkEmail ? values.email : undefined,
          phone: checkPhone ? values.phone : undefined,
        },
        leads,
        customers,
        {
          excludeCustomerId: customer?.id,
          excludeLeadId: customer?.sourceLeadId || undefined,
        }
      );

      if (localCheck.emailMatch) {
        setError('email', {
          type: 'manual',
          message: formatContactDuplicateError('email', localCheck.emailMatch),
        });
      }
      if (localCheck.phoneMatch) {
        setError('phone', {
          type: 'manual',
          message: formatContactDuplicateError('phone', localCheck.phoneMatch),
        });
      }
      if (localCheck.emailMatch || localCheck.phoneMatch) {
        return;
      }

      const remoteCheck = await checkRemoteContactDuplicate(supabase, {
        email: checkEmail ? values.email : undefined,
        phone: checkPhone ? values.phone : undefined,
        excludeCustomerId: customer?.id,
        excludeLeadId: customer?.sourceLeadId || undefined,
      });
      if (remoteCheck.emailMatch || remoteCheck.phoneMatch) {
        if (remoteCheck.emailMatch) {
          setRemoteEmailState({ key: emailKeyAtSubmit, match: remoteCheck.emailMatch });
          setError('email', {
            type: 'manual',
            message: formatContactDuplicateError('email', remoteCheck.emailMatch),
          });
        }
        if (remoteCheck.phoneMatch) {
          setRemotePhoneState({ key: phoneKeyAtSubmit, match: remoteCheck.phoneMatch });
          setError('phone', {
            type: 'manual',
            message: formatContactDuplicateError('phone', remoteCheck.phoneMatch),
          });
        }
        return;
      }
    }

    const qualCheck = validateAndNormalizeQualification(
      values.highestQualification,
      customQualMode
    );
    if (qualCheck.error) {
      setError('highestQualification', {
        type: 'manual',
        message: qualCheck.error,
      });
      return;
    }

    const rawPassport = values.passportNumber?.trim() ?? '';
    const passportValue = settings.application.requirePassportMasking
      ? maskPassportValue(rawPassport)
      : rawPassport;
    const parsedAge = values.age?.trim() ? Number(values.age.trim()) : undefined;

    const payload = {
      customerCode: values.customerCode?.trim() || undefined,
      fullName: values.fullName.trim(),
      email: values.email?.trim() ?? '',
      phone: toE164PhoneNumber(values.phone, phoneCountry),
      dateOfBirth: values.dateOfBirth?.trim() ?? '',
      age:
        parsedAge !== undefined && !Number.isNaN(parsedAge) && parsedAge >= 16 && parsedAge <= 100
          ? Math.round(parsedAge)
          : undefined,
      experienceLevel: values.experienceLevel?.trim() || undefined,
      highestQualification: qualCheck.value,
      nationality: values.nationality?.trim() ?? '',
      passportNumber: passportValue,
      currentCity: values.currentCity?.trim() ?? '',
      interestedDestination: values.interestedDestination.trim(),
      visaCategory: values.visaCategory.trim(),
      serviceCategory: (values.serviceCategory?.trim() || undefined) as
        | ImmigrationServiceCategory
        | undefined,
      serviceSubcategory: values.serviceSubcategory?.trim() || undefined,
      serviceDetails: (values.serviceDetails ?? {}) as ServiceSpecificDetails,
      journeyStep: values.journeyStep?.trim() || undefined,
      assignedCounsellorId:
        values.assignedCounsellorId === 'UNASSIGNED'
          ? ''
          : values.assignedCounsellorId ?? '',
      status: (values.status?.trim() || customer?.status || 'Active') as CustomerStatus,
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
      handleDialogOpenChange(false);
    } catch (err) {
      setSubmitErrorState({
        key: submitKeyAtSubmit,
        message: err instanceof Error ? err.message : 'Unable to save client.',
      });
    }
  };

  const effectiveEmailAlert = emailCollision ?? remoteEmailMatch;
  const effectivePhoneAlert = phoneCollision ?? remotePhoneMatch;

  const handleOpenDuplicateMatch = (
    match: DuplicateSummaryEntry | RemoteContactDuplicateMatch
  ) => {
    if (!match.id) return;
    if (match.entityType === 'Client') {
      const existingCustomer = customers.find((c) => c.id === match.id);
      if (existingCustomer && onOpenExistingCustomer) {
        handleDialogOpenChange(false);
        onOpenExistingCustomer(existingCustomer);
        return;
      }
      handleDialogOpenChange(false);
      router.push(`/clients?clientId=${match.id}`);
      return;
    }
    handleDialogOpenChange(false);
    router.push(`/leads?leadId=${match.id}`);
  };

  return (
    <Dialog open={open} onOpenChange={handleDialogOpenChange}>
      <DialogContent
        preventOutsideClose
        className="sm:max-w-[700px] max-h-[90vh] overflow-y-auto"
      >
        <DialogHeader>
          <DialogTitle>
            {isEditing ? 'Edit Client Profile' : 'Add Client'}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Update the client's details below."
              : "Enter the client's details below to create a new client record."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {submitError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-900"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{submitError}</span>
            </div>
          )}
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
              <Input
                id="cust-name"
                placeholder="Full name"
                {...register('fullName', {
                  onChange: () => {
                    void trigger('fullName');
                  },
                })}
              />
            </FormField>

            <FormField label="Email" htmlFor="cust-email" error={errors.email?.message}>
              <Input
                id="cust-email"
                type="email"
                placeholder="client@company.com"
                {...register('email', {
                  onChange: () => {
                    void trigger('email');
                  },
                })}
              />
              {effectiveEmailAlert && (
                <DuplicateContactAlert
                  field="email"
                  entityType={effectiveEmailAlert.entityType}
                  fullName={effectiveEmailAlert.fullName}
                  recordId={effectiveEmailAlert.id}
                  recordCode={
                    'clientCode' in effectiveEmailAlert
                      ? effectiveEmailAlert.clientCode
                      : effectiveEmailAlert.entityType === 'Client'
                        ? effectiveEmailAlert.secondaryLabel
                        : null
                  }
                  secondaryLabel={
                    'secondaryLabel' in effectiveEmailAlert
                      ? `${effectiveEmailAlert.secondaryLabel} · ${getCounsellorName(effectiveEmailAlert.assignedCounsellorId)}`
                      : effectiveEmailAlert.stageOrStatus
                  }
                  canView={'canView' in effectiveEmailAlert ? effectiveEmailAlert.canView : true}
                  onView={
                    effectiveEmailAlert.id
                      ? () => handleOpenDuplicateMatch(effectiveEmailAlert)
                      : undefined
                  }
                />
              )}
            </FormField>

            <FormField label="Phone" htmlFor="cust-phone" required error={errors.phone?.message}>
              <Controller
                control={control}
                name="phone"
                render={({ field }) => (
                  <InternationalPhoneInput
                    id="cust-phone"
                    value={field.value ?? ''}
                    country={phoneCountry}
                    onCountryChange={(nextCountry) => {
                      setPhoneCountry(nextCountry);
                      if ((field.value ?? '').trim()) {
                        window.setTimeout(() => void trigger('phone'), 0);
                      }
                    }}
                    hasError={Boolean(errors.phone)}
                    onChange={(nextVal) => {
                      field.onChange(nextVal);
                      void trigger('phone');
                    }}
                    onBlur={field.onBlur}
                  />
                )}
              />
              {effectivePhoneAlert && (
                <DuplicateContactAlert
                  field="phone"
                  entityType={effectivePhoneAlert.entityType}
                  fullName={effectivePhoneAlert.fullName}
                  recordId={effectivePhoneAlert.id}
                  recordCode={
                    'clientCode' in effectivePhoneAlert
                      ? effectivePhoneAlert.clientCode
                      : effectivePhoneAlert.entityType === 'Client'
                        ? effectivePhoneAlert.secondaryLabel
                        : null
                  }
                  secondaryLabel={
                    'secondaryLabel' in effectivePhoneAlert
                      ? `${effectivePhoneAlert.secondaryLabel} · ${getCounsellorName(effectivePhoneAlert.assignedCounsellorId)}`
                      : effectivePhoneAlert.stageOrStatus
                  }
                  canView={'canView' in effectivePhoneAlert ? effectivePhoneAlert.canView : true}
                  onView={
                    effectivePhoneAlert.id
                      ? () => handleOpenDuplicateMatch(effectivePhoneAlert)
                      : undefined
                  }
                />
              )}
            </FormField>

            <FormField
              label="Date of Birth"
              htmlFor="cust-dob"
              error={errors.dateOfBirth?.message}
            >
              <Input
                id="cust-dob"
                type="date"
                min="1900-01-01"
                max={todayISO}
                {...register('dateOfBirth', {
                  onChange: () => {
                    void trigger('dateOfBirth');
                  },
                })}
              />
            </FormField>

            <FormField
              label="Nationality"
              htmlFor="cust-nationality"
              error={errors.nationality?.message}
            >
              <Input
                id="cust-nationality"
                placeholder="e.g. Indian"
                {...register('nationality', {
                  onChange: () => {
                    void trigger('nationality');
                    if (getValues('passportNumber')?.trim()) {
                      void trigger('passportNumber');
                    }
                  },
                })}
              />
            </FormField>

            <FormField
              label="Passport Number"
              htmlFor="cust-passport"
              error={errors.passportNumber?.message}
            >
              <Input
                id="cust-passport"
                placeholder="e.g. A1234567 (India) or passport number"
                {...register('passportNumber', {
                  onChange: () => {
                    void trigger('passportNumber');
                  },
                })}
              />
            </FormField>

            <FormField
              label="Current City"
              htmlFor="cust-current-city"
              error={errors.currentCity?.message}
            >
              <Input
                id="cust-current-city"
                placeholder="Current city"
                {...register('currentCity', {
                  onChange: () => {
                    void trigger('currentCity');
                  },
                })}
              />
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
                  <Select value={field.value || ''} onValueChange={field.onChange}>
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
                    value={field.value || ''}
                    onValueChange={(nextVal) => {
                      field.onChange(nextVal === '__NONE__' ? '' : nextVal);
                      setValue('serviceSubcategory', '');
                    }}
                  >
                    <SelectTrigger aria-label="Service Category">
                      <SelectValue placeholder="Select service category" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__NONE__">Not specified</SelectItem>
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

            <FormField label="Client Age" htmlFor="cust-age" error={errors.age?.message}>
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
                    value={field.value || ''}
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

            <HighestQualificationField
              inputId="client-custom-qualification"
              value={watchedQual}
              customMode={customQualMode}
              onCustomModeChange={setCustomQualMode}
              error={errors.highestQualification?.message}
              onClearError={() => clearErrors('highestQualification')}
              onChange={(nextValue) =>
                setValue('highestQualification', nextValue, { shouldDirty: true })
              }
            />

            <FormField label="Service Journey Step">
              <Controller
                control={control}
                name="journeyStep"
                render={({ field }) => (
                  <Select
                    value={field.value || ''}
                    onValueChange={(v) => field.onChange(v === '__NONE__' ? '' : v)}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select journey step" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__NONE__">Not specified</SelectItem>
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
                      <Select
                        value={field.value || ''}
                        onValueChange={(v) => field.onChange(v === 'UNASSIGNED' ? '' : v)}
                      >
                        <SelectTrigger aria-label="Assigned Employee">
                          <SelectValue placeholder="Select employee" />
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
                  <Select
                    value={field.value || ''}
                    onValueChange={(v) => field.onChange(v === '__NONE__' ? '' : v)}
                  >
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

          <DuplicateSummaryBanner
            emailMatch={
              effectiveEmailAlert
                ? {
                    entityType: effectiveEmailAlert.entityType,
                    id: effectiveEmailAlert.id,
                    fullName: effectiveEmailAlert.fullName,
                    recordCode:
                      'clientCode' in effectiveEmailAlert
                        ? effectiveEmailAlert.clientCode
                        : effectiveEmailAlert.entityType === 'Client'
                          ? effectiveEmailAlert.secondaryLabel
                          : null,
                  }
                : null
            }
            phoneMatch={
              effectivePhoneAlert
                ? {
                    entityType: effectivePhoneAlert.entityType,
                    id: effectivePhoneAlert.id,
                    fullName: effectivePhoneAlert.fullName,
                    recordCode:
                      'clientCode' in effectivePhoneAlert
                        ? effectivePhoneAlert.clientCode
                        : effectivePhoneAlert.entityType === 'Client'
                          ? effectivePhoneAlert.secondaryLabel
                          : null,
                  }
                : null
            }
            onViewMatch={handleOpenDuplicateMatch}
          />

          {isCheckingDuplicates && (
            <p className="text-[11px] text-slate-500">
              Checking existing Leads and Clients for duplicates...
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => handleDialogOpenChange(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting || isDuplicateCollision || isCheckingDuplicates}
            >
              {isCheckingDuplicates
                ? 'Checking...'
                : isEditing
                  ? 'Save Changes'
                  : 'Add Client'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
